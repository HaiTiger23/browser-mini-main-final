const { app, BrowserWindow, ipcMain, session, globalShortcut, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { ElectronBlocker } = require('@ghostery/adblocker-electron');
const fetch = require('cross-fetch');

let mainWindow, tray;
let lastBounds;

async function initAdBlocker() {
    const blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch);
    blocker.enableBlockingInSession(session.defaultSession);
    blocker.on('request-blocked', req => console.log('❌ Blocked:', req.url));
}

// Cấu hình thư mục userData
app.setPath('userData', path.join(app.getPath('appData'), 'BrowserMini'));

// Tạo thư mục nếu chưa tồn tại
if (!fs.existsSync(app.getPath('userData'))) {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
}

const extensionsDir = path.join(app.getPath('userData'), 'extensions');

// Đảm bảo thư mục extensions tồn tại
if (!fs.existsSync(extensionsDir)) {
    fs.mkdirSync(extensionsDir, { recursive: true });
}

// Load extensions từ thư mục
async function loadExtensions() {
    const extensionIds = fs.readdirSync(extensionsDir);
    
    for (const extensionId of extensionIds) {
        const extensionPath = path.join(extensionsDir, extensionId);
        try {
            await session.defaultSession.loadExtension(extensionPath);
            console.log(`Loaded extension: ${extensionId}`);
        } catch (err) {
            console.error(`Failed to load extension ${extensionId}:`, err);
        }
    }
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1024,
        height: 768,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            show: false, // ban đầu ẩn
            frame: false, // bỏ khung
            skipTaskbar: true, // 💥 không hiện taskbar
            alwaysOnTop: true, // bật kiểu floating
            webviewTag: true,
            webSecurity: false,
            additionalArguments: ['--enable-features=SharedArrayBuffer'],
            allowRunningInsecureContent: true,
            // Thêm các tùy chọn bảo mật và tương thích
            sandbox: false,
            webgl: true,
            plugins: true,
            experimentalFeatures: true,
            nodeIntegrationInSubFrames: true,
            // Bật các tính năng mới
            enableBlinkFeatures: 'OverlayScrollbar,OverlayScrollbarFlashAfterAnyScrollUpdate,OverlayScrollbarFlashWhenMouseEnter',
            // Tắt cảnh báo về chính sách bảo mật
            disableBlinkFeatures: 'BlockCredentialedSubresources',
            // Bật các API mới
            nativeWindowOpen: true,
            // Bật WebRTC
            enableWebRtc: true,
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        alwaysOnTop: true,
        autoHideMenuBar: true,
        frame: false,
    });
    
    // Bật DevTools mặc định để debug
    // mainWindow.webContents.openDevTools();

    mainWindow.loadFile(path.join(__dirname, 'src/index.html'));

    // 🚫 Inject YouTube ad-skip logic + hide banners
    mainWindow.webContents.on('did-finish-load', () => {
        const url = mainWindow.webContents.getURL();

        // only run on YouTube domains
        if (url.includes('youtube.com')) {
            // 1️⃣ Hide ad elements with CSS
            mainWindow.webContents.insertCSS(`
                .ytp-ad-module, .ytp-ad-player-overlay, .ytp-ad-overlay-container,
                .ytp-ad-text, .ytp-ad-image-overlay, .ytp-ad-overlay-slot,
                .ytp-ad-preview-container, .ytp-ad-overlay-close-button {
                    display: none !important;
                    opacity: 0 !important;
                    pointer-events: none !important;
                }
            `);

            // 2️⃣ Inject JS script that auto-skips ads
            mainWindow.webContents.executeJavaScript(`
                function skipYouTubeAds() {
                    const skipBtn = document.querySelector('.ytp-ad-skip-button, .ytp-ad-overlay-close-button');
                    if (skipBtn) skipBtn.click();

                    const video = document.querySelector('video');
                    const adPlaying = document.querySelector('.ad-showing');
                    if (video && adPlaying) {
                        video.currentTime = video.duration; // skip ad
                    }

                    document.querySelectorAll('.ytp-ad-module, .ytp-ad-player-overlay').forEach(el => el.remove());
                }

                setInterval(skipYouTubeAds, 1000);
            `).then(() => console.log('🚀 YouTube ad-skip script injected!'));
        }
    });
    mainWindow.webContents.on('before-input-event', (event, input) => {
        if ((input.key.toLowerCase() === 'r' && input.control) || input.key === 'F5') {
            console.log('Reloading current tab...');
            mainWindow.webContents.send('reload-current-tab');
            event.preventDefault();
            return;
        }
        });


    // Handle IPC messages
    ipcMain.on('minimize-window', () => {
        if (mainWindow.isVisible()) {
        mainWindow.hide();
        }
    });

    ipcMain.on('close-window', () => {
        if (tray) tray.destroy(); // 💥 xoá icon tray
        app.quit();        
    });

    ipcMain.on('toggle-pin', () => {
        const isPinned = mainWindow.isAlwaysOnTop();
        mainWindow.setAlwaysOnTop(!isPinned);
        mainWindow.webContents.send('pin-status-changed', !isPinned);
    });

    ipcMain.on('set-opacity', (event, opacity) => {
        mainWindow.setOpacity(opacity / 100);
    });

    ipcMain.on('toggle-fullscreen', () => {
        mainWindow.setFullScreen(!mainWindow.isFullScreen());Z
    });

    // Extension management
    ipcMain.handle('install-extension', async (event, crxPath) => {
        try {
            const extPath = path.join(extensionsDir, path.basename(crxPath, '.crx'));
            // Copy extension files to extensions directory
            // Implement extension installation logic here
            const extension = await session.defaultSession.loadExtension(extPath);
            return { success: true, id: extension.id };
        } catch (err) {
            return { success: false, error: err.message };
        }
    });

    ipcMain.handle('uninstall-extension', async (event, extensionId) => {
        try {
            await session.defaultSession.removeExtension(extensionId);
            // Remove extension files
            const extPath = path.join(extensionsDir, extensionId);
            fs.rmSync(extPath, { recursive: true, force: true });
            return { success: true };
        } catch (err) {
            return { success: false, error: err.message };
        }
    });

    ipcMain.handle('get-extensions', async () => {
        const extensions = session.defaultSession.getAllExtensions();
        return extensions;
    });
}

app.whenReady().then(async () => {
    await initAdBlocker();
    loadExtensions();
    createWindow();
    
    app.on('activate', function () {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
    
    // Biến cờ để kiểm tra đang trong quá trình đóng ứng dụng
    let isQuitting = false;
    
    // Lắng nghe sự kiện đã sẵn sàng đóng từ renderer
    ipcMain.once('app-ready-to-quit', () => {
        console.log('Đã nhận tín hiệu sẵn sàng đóng từ renderer');
        if (!mainWindow.isDestroyed()) {
            mainWindow.destroy();
        }
        app.quit();
    });
    
    // Lưu trạng thái trước khi đóng
    app.on('before-quit', (e) => {
        if (isQuitting) return;
        
        e.preventDefault(); // Ngăn không cho đóng ngay lập tức
        
        if (mainWindow && !mainWindow.isDestroyed()) {
            isQuitting = true;
            console.log('Bắt đầu quá trình đóng ứng dụng...');
            
            // Gửi sự kiện lưu trạng thái
            mainWindow.webContents.send('app-will-quit');
            
            // Đặt timeout dự phòng nếu không nhận được tín hiệu từ renderer
            setTimeout(() => {
                if (!app.isQuitting) return;
                console.log('Đóng ứng dụng do timeout...');
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.destroy();
                }
                app.quit();
            }, 2000); // 2 giây timeout
        } else {
            app.quit();
        }
    });
    
    // Xử lý khi đóng tất cả cửa sổ
    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            // Không gọi app.quit() ở đây nữa vì sẽ được xử lý bởi before-quit
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.destroy();
            }
        }
    });
     // 🧠 Alt + Space để bật/tắt cửa sổ
    globalShortcut.register('Shift+Z+Space', () => {
        if (mainWindow.isVisible()) {
            // lưu lại vị trí hiện tại trước khi ẩn
            lastBounds = mainWindow.getBounds();
            mainWindow.hide();
        } else {
            // khôi phục vị trí cũ (nếu có)
            if (lastBounds) mainWindow.setBounds(lastBounds);
            mainWindow.show();
            mainWindow.focus();
        }
    });

    // ⚙️ Thêm icon tray để thoát app
    tray = new Tray(path.join(__dirname, 'src/assets/icons/png/16x16.png'));
    const contextMenu = Menu.buildFromTemplate([
        { label: 'Open', click: () => mainWindow.show() },
        { label: 'Quit', click: () => app.quit() },
    ]);
    tray.setToolTip('Bropi');
    tray.setContextMenu(contextMenu);
    app.on('window-all-closed', (e) => {
        e.preventDefault();
        });

});
