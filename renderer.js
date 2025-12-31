let activeTabId = null;
const tabs = new Map();
const ZOOM_STEP = 0.1;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.0;
const STORAGE_KEY = 'browser_tabs_state';

function createTab(url = 'https://www.google.com') {
    const tabId = 'tab-' + Date.now();
    
    // Create tab button with close button
    const tabButton = document.createElement('div');
    tabButton.className = 'tab';
    tabButton.dataset.tabId = tabId;
    
    const tabTitle = document.createElement('span');
    tabTitle.textContent = 'New Tab';
    
    const closeButton = document.createElement('button');
    closeButton.className = 'tab-close';
    closeButton.innerHTML = '&times;';
    closeButton.addEventListener('click', (e) => {
        e.stopPropagation();
        closeTab(tabId);
    });
    
    tabButton.appendChild(tabTitle);
    tabButton.appendChild(closeButton);
    tabButton.addEventListener('click', (e) => {
        // Chỉ kích hoạt tab nếu click vào chính tab, không phải nút đóng
        if (e.target === tabButton || e.target === tabTitle) {
            activateTab(tabId);
        }
    });
    
    // Insert tab button before the new-tab button
    const newTabButton = document.getElementById('new-tab');
    document.getElementById('tabs').insertBefore(tabButton, newTabButton);
    
    // Create webview with better configuration
    const webview = document.createElement('webview');
    webview.setAttribute('src', url);
    webview.setAttribute('data-tab-id', tabId);
    webview.setAttribute('allowpopups', 'true');
    webview.setAttribute('allowfullscreen', 'true');
    webview.setAttribute('allowpaymentrequest', '');
    webview.setAttribute('allow', 'autoplay; camera; microphone; display-capture; fullscreen');
    webview.setAttribute('webpreferences', 'contextIsolation=no,nodeIntegration=yes,webviewTag=yes');
    
    // Thêm style cho webview
    webview.style.display = 'none';
    webview.style.width = '100%';
    webview.style.height = '100%';
    webview.style.border = 'none';
    
    // Thêm webview vào DOM
    document.getElementById('webviews').appendChild(webview);
    
    // Xử lý sự kiện khi webview đã tải xong
    webview.addEventListener('did-finish-load', () => {
        // Kích hoạt tab sau khi tải xong
        if (tabs.size === 1) {  // Chỉ kích hoạt nếu đây là tab đầu tiên
            activateTab(tabId);
        }
        
        // Gửi sự kiện đã tải xong
        webview.send('webview-ready');
    });
    
    // Xử lý lỗi tải trang
    webview.addEventListener('did-fail-load', (event) => {
        console.error(`Lỗi tải trang ${url}:`, event);
    });
    
    // Bật DevTools cho webview (có thể bỏ comment để debug)
    // webview.addEventListener('dom-ready', () => {
    //     webview.openDevTools();
    // });
    // Store tab info
    const tabInfo = { 
        button: tabButton, 
        webview, 
        url,
        zoomLevel: 1.0, // Mặc định zoom 100%
        title: 'New Tab' // Thêm title mặc định
    };
    tabs.set(tabId, tabInfo);
    
    // Lưu trạng thái các tab khi có thay đổi
    saveTabsState();
    
    // Cập nhật sự kiện để lưu trạng thái khi URL thay đổi
    webview.addEventListener('did-navigate', () => saveTabsState());
    webview.addEventListener('page-title-updated', (e) => {
        tabInfo.title = e.title || tabInfo.title;
        tabButton.textContent = tabInfo.title;
        saveTabsState();
    });
    
    // Update tab title when page loads
    webview.addEventListener('page-title-updated', (e) => {
        const tab = tabs.get(tabId);
        if (tab) {
            tab.title = e.title || 'New Tab';
            const titleSpan = tab.button.querySelector('span');
            if (titleSpan) {
                titleSpan.textContent = tab.title;
            }
        }
    });

    // Update URL bar when navigation occurs
    webview.addEventListener('did-navigate', (e) => {
        const tab = tabs.get(tabId);
        if (tab) {
            tab.url = e.url;
            if (tabId === activeTabId) {
                document.getElementById('url-input').value = e.url;
            }
        }
    });
    
    activateTab(tabId);
    return tabId;
}

function activateTab(tabId) {
    // Deactivate current tab
    if (activeTabId) {
        const currentTab = tabs.get(activeTabId);
        if (currentTab) {
            currentTab.button.classList.remove('active');
            currentTab.webview.classList.remove('active');
        }
    }
    
    // Activate new tab
    const newTab = tabs.get(tabId);
    if (newTab) {
        newTab.button.classList.add('active');
        newTab.webview.classList.add('active');
        document.getElementById('url-input').value = newTab.webview.getURL();
        activeTabId = tabId;
    }
}

// Xử lý sự kiện phím tắt zoom
document.addEventListener('keydown', (e) => {
    // Chỉ xử lý khi đang nhấn Ctrl
    if (!e.ctrlKey) return;
    
    const activeTab = tabs.get(activeTabId);
    if (!activeTab) return;
    
    // Ngăn hành vi mặc định của trình duyệt
    e.preventDefault();
    
    switch(e.key) {
        case '=':
        case '+':
            // Ctrl + + để zoom in
            setZoom(activeTab, activeTab.zoomLevel + ZOOM_STEP);
            break;
            
        case '-':
        case '_':
            // Ctrl + - để zoom out
            setZoom(activeTab, activeTab.zoomLevel - ZOOM_STEP);
            break;
            
        case '0':
            // Ctrl + 0 để reset zoom về 100%
            setZoom(activeTab, 1.0);
            break;
    }
});

// Hàm thiết lập zoom level
function setZoom(tab, zoomLevel) {
    // Giới hạn zoom trong khoảng MIN_ZOOM đến MAX_ZOOM
    zoomLevel = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomLevel));
    
    // Làm tròn đến 1 chữ số thập phân
    zoomLevel = Math.round(zoomLevel * 10) / 10;
    
    // Cập nhật zoom level
    tab.zoomLevel = zoomLevel;
    
    // Áp dụng zoom cho webview
    tab.webview.style.transform = `scale(${zoomLevel})`;
    
    // Điều chỉnh kích thước container để phù hợp với zoom
    const webviewContainer = document.getElementById('webviews');
    webviewContainer.style.width = `${100 / zoomLevel}%`;
    webviewContainer.style.height = `${100 / zoomLevel}%`;
    webviewContainer.style.transformOrigin = '0 0';
    
    // Hiển thị thông báo zoom level
    showZoomNotification(zoomLevel);
}

// Hiển thị thông báo zoom level
function showZoomNotification(zoomLevel) {
    // Xóa thông báo cũ nếu có
    let notification = document.getElementById('zoom-notification');
    if (!notification) {
        notification = document.createElement('div');
        notification.id = 'zoom-notification';
        notification.style.position = 'fixed';
        notification.style.bottom = '20px';
        notification.style.right = '20px';
        notification.style.backgroundColor = 'rgba(0, 0, 0, 0.7)';
        notification.style.color = 'white';
        notification.style.padding = '10px 15px';
        notification.style.borderRadius = '5px';
        notification.style.zIndex = '1000';
        notification.style.transition = 'opacity 0.3s';
        document.body.appendChild(notification);
    }
    
    // Cập nhật nội dung
    notification.textContent = `Zoom: ${Math.round(zoomLevel * 100)}%`;
    notification.style.opacity = '1';
    
    // Ẩn thông báo sau 1.5 giây
    clearTimeout(notification.timeout);
    notification.timeout = setTimeout(() => {
        notification.style.opacity = '0';
    }, 1500);
}

// Lưu trạng thái các tab vào localStorage
function saveTabsState() {
    try {
        const tabsState = [];
        let activeIndex = 0;
        
        // Lấy thông tin tất cả các tab
        let index = 0;
        for (const [id, tab] of tabs.entries()) {
            try {
                const url = tab.webview ? tab.webview.getURL() : (tab.url || 'about:blank');
                const title = tab.title || 'New Tab';
                const zoomLevel = tab.zoomLevel || 1.0;
                
                // Chỉ lưu các tab hợp lệ
                if (url && url !== 'about:blank') {
                    tabsState.push({
                        id,
                        url,
                        title,
                        zoomLevel
                    });
                    
                    if (id === activeTabId) {
                        activeIndex = tabsState.length - 1;
                    }
                }
            } catch (e) {
                console.error('Lỗi khi lưu tab:', e);
            }
            index++;
        }
        
        // Chỉ lưu nếu có ít nhất một tab
        if (tabsState.length > 0) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                tabs: tabsState,
                activeIndex
            }));
            console.log('Đã lưu trạng thái tab:', { tabCount: tabsState.length, activeIndex });
        } else {
            localStorage.removeItem(STORAGE_KEY);
        }
    } catch (error) {
        console.error('Lỗi khi lưu trạng thái tab:', error);
    }
}

// Tải lại các tab đã lưu
function loadTabsState() {
    try {
        console.log('Đang tải lại các tab đã lưu...');
        const savedState = localStorage.getItem(STORAGE_KEY);
        if (!savedState) {
            console.log('Không tìm thấy dữ liệu tab đã lưu');
            return false;
        }
        
        let parsedState;
        try {
            parsedState = JSON.parse(savedState);
        } catch (e) {
            console.error('Lỗi phân tích dữ liệu đã lưu:', e);
            localStorage.removeItem(STORAGE_KEY); // Xóa dữ liệu lỗi
            return false;
        }
        
        const { tabs: savedTabs = [], activeIndex = 0 } = parsedState;
        
        if (!Array.isArray(savedTabs) || savedTabs.length === 0) {
            console.log('Không có tab nào được lưu');
            return false;
        }
        
        console.log(`Đang khôi phục ${savedTabs.length} tab...`);
        
        // Xóa tab mặc định nếu có
        while (tabs.size > 0) {
            const firstTabId = tabs.keys().next().value;
            closeTab(firstTabId);
        }
        
        // Tạo lại các tab đã lưu
        let activeTabRestored = false;
        
        const loadTab = (index) => {
            if (index >= savedTabs.length) {
                // Tất cả các tab đã được tải, kích hoạt tab active
                if (activeIndex >= 0 && activeIndex < savedTabs.length) {
                    const tabIdToActivate = Array.from(tabs.keys())[activeIndex];
                    if (tabIdToActivate) {
                        console.log(`Kích hoạt tab: ${tabIdToActivate}`);
                        activateTab(tabIdToActivate);
                    }
                }
                return;
            }
            
            const tab = savedTabs[index];
            if (!tab || !tab.url) {
                loadTab(index + 1);
                return;
            }
            
            console.log(`Đang tạo tab: ${tab.url}`);
            const tabId = createTab(tab.url);
            const tabInfo = tabs.get(tabId);
            
            if (tabInfo) {
                tabInfo.title = tab.title || 'New Tab';
                const titleSpan = tabInfo.button.querySelector('span');
                if (titleSpan) {
                    titleSpan.textContent = tabInfo.title;
                }
                
                // Áp dụng zoom nếu có
                if (tab.zoomLevel && tab.zoomLevel !== 1.0) {
                    // Đợi một chút để webview tải xong trước khi áp dụng zoom
                    setTimeout(() => {
                        setZoom(tabInfo, tab.zoomLevel);
                    }, 500);
                }
                
                // Kích hoạt tab đang active
                if (index === activeIndex) {
                    console.log(`Đặt tab ${tabId} là active`);
                    activeTabRestored = true;
                    activateTab(tabId);
                }
            }
            
            // Tải tab tiếp theo sau một khoảng thời gian nhỏ
            setTimeout(() => loadTab(index + 1), 100);
        };
        
        // Bắt đầu tải các tab
        loadTab(0);
        
        return true;
    } catch (error) {
        console.error('Lỗi khi tải lại trạng thái tab:', error);
        return false;
    }
}

// Hàm đóng tab
function closeTab(tabId) {
    const tab = tabs.get(tabId);
    if (!tab) return;
    
    // Xóa các phần tử DOM
    tab.button.remove();
    tab.webview.remove();
    
    // Xóa khỏi danh sách tabs
    tabs.delete(tabId);
    
    // Nếu đang đóng tab đang active, chọn tab khác
    if (activeTabId === tabId) {
        const remainingTabs = Array.from(tabs.keys());
        if (remainingTabs.length > 0) {
            activateTab(remainingTabs[0]);
        } else {
            activeTabId = null;
            // Nếu không còn tab nào, tạo tab mới
            createTab();
        }
    }
    
    // Lưu lại trạng thái
    saveTabsState();
}

// Lắng nghe sự kiện đóng ứng dụng
const { ipcRenderer } = require('electron');

let isSavingState = false;

ipcRenderer.on('app-will-quit', async (event) => {
    if (isSavingState) return;
    isSavingState = true;
    
    console.log('Ứng dụng sắp đóng, đang lưu trạng thái...');
    
    try {
        // Lưu trạng thái đồng bộ
        saveTabsState();
        
        // Đảm bảo dữ liệu được ghi vào disk
        await new Promise(resolve => setTimeout(resolve, 50));
        
        // Gửi tín hiệu đã sẵn sàng đóng
        ipcRenderer.send('app-ready-to-quit');
    } catch (error) {
        console.error('Lỗi khi lưu trạng thái trước khi đóng:', error);
        ipcRenderer.send('app-ready-to-quit');
    }
});

// Initialize first tab
document.addEventListener('DOMContentLoaded', () => {
    console.log('Renderer loaded');
    
    // Thử tải lại các tab đã lưu, nếu không có thì tạo tab mới
    if (!loadTabsState()) {
        createTab();
    }
    
    // New tab button
    document.getElementById('new-tab').addEventListener('click', () => {
        createTab();
    });
    
    // URL bar handling
    const urlInput = document.getElementById('url-input');
    
    function loadURL() {
        const activeTab = tabs.get(activeTabId);
        if (!activeTab) return;
        
        let url = urlInput.value.trim();
        if (!url) return;
        
        // Thêm https:// nếu URL không có protocol
        if (!/^https?:\/\//i.test(url)) {
            // Kiểm tra xem có phải là địa chỉ IP hoặc localhost không
            if (/^(localhost|\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}|\[[:a-fA-F0-9:]+\])(:\d+)?(\/.*)?$/.test(url)) {
                url = 'http://' + url;
            } else if (/\.\w{2,}$/.test(url)) {
                // Nếu có dấu chấm và phần mở rộng tên miền
                url = 'https://' + url;
            } else {
                // Mặc định tìm kiếm Google
                url = 'https://www.google.com/search?q=' + encodeURIComponent(url);
            }
        }
        
        console.log('Loading URL:', url);
        
        try {
            // Thêm listener cho sự kiện lỗi
            const errorHandler = (event) => {
                console.error('Lỗi tải trang:', event);
                activeTab.webview.removeEventListener('did-fail-load', errorHandler);
                
                // Hiển thị thông báo lỗi
                const errorDiv = document.createElement('div');
                errorDiv.style.position = 'fixed';
                errorDiv.style.top = '50%';
                errorDiv.style.left = '50%';
                errorDiv.style.transform = 'translate(-50%, -50%)';
                errorDiv.style.backgroundColor = 'rgba(255, 0, 0, 0.8)';
                errorDiv.style.color = 'white';
                errorDiv.style.padding = '20px';
                errorDiv.style.borderRadius = '5px';
                errorDiv.style.zIndex = '9999';
                errorDiv.style.maxWidth = '80%';
                errorDiv.style.textAlign = 'center';
                errorDiv.style.fontFamily = 'Arial, sans-serif';
                errorDiv.innerHTML = `
                    <h3>Không thể tải trang</h3>
                    <p>Không thể tải URL: <strong>${url}</strong></p>
                    <p>Mã lỗi: ${event.errorCode} - ${event.errorDescription || 'Không xác định'}</p>
                    <button onclick="this.parentNode.remove()" style="
                        margin-top: 10px;
                        padding: 5px 15px;
                        background: white;
                        border: none;
                        border-radius: 3px;
                        cursor: pointer;
                    ">Đóng</button>
                `;
                
                // Thêm vào webview
                activeTab.webview.shadowRoot.appendChild(errorDiv);
                
                // Tự động xóa sau 10 giây
                setTimeout(() => {
                    if (errorDiv.parentNode) {
                        errorDiv.remove();
                    }
                }, 10000);
            };
            
            activeTab.webview.addEventListener('did-fail-load', errorHandler);
            
            // Tải URL
            activeTab.webview.loadURL(url);
            
        } catch (error) {
            console.error('Lỗi khi tải URL:', error);
        }
    }
    urlInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            loadURL();
        }
    });
});
