const { ipcRenderer } = require('electron');

class Tab {
    constructor(url = 'https://www.youtube.com') {
        this.id = 'tab-' + Date.now();
        this.url = url;
        this.createElements();
        this.setupEventListeners();
    }

    createElements() {
        // Create tab button
        this.button = document.createElement('button');
        this.button.className = 'tab';

        // Create title span
        this.titleSpan = document.createElement('span');
        this.titleSpan.className = 'title';
        this.titleSpan.textContent = 'New Tab';
        this.button.appendChild(this.titleSpan);

        // Create close button
        this.closeButton = document.createElement('span');
        this.closeButton.className = 'close-button';
        this.closeButton.innerHTML = '×';
        this.button.appendChild(this.closeButton);

        this.button.dataset.tabId = this.id;

        // Create webview
        this.webview = document.createElement('webview');
        this.webview.setAttribute('src', this.url);
        this.webview.setAttribute('data-tab-id', this.id);
        this.webview.shadowRoot.querySelector('iframe').style.height = '100%';
        this.webview.setAttribute('allowpopups', 'true');
    }

    setupEventListeners() {
        // Tab button click
        this.button.addEventListener('click', (e) => {
            // Ignore if close button was clicked
            if (e.target !== this.closeButton) {
                BrowserTabs.activateTab(this.id);
            }
        });

        // Close button click
        this.closeButton.addEventListener('click', () => {
            BrowserTabs.closeTab(this.id);
        });

        // Webview events
        this.webview.addEventListener('page-title-updated', (e) => {
            this.titleSpan.textContent = e.title || 'New Tab';
        });

        this.webview.addEventListener('did-start-loading', () => {
            this.titleSpan.textContent = 'Loading...';
        });
        this.webview.addEventListener('did-stop-loading', (e) => {
            this.titleSpan.textContent = this.webview.getTitle() || this.webview.getURL();
        });

        this.webview.addEventListener('did-fail-load', (e) => {
            if (e.errorCode !== -3) {
                this.titleSpan.textContent = 'Error';
                this.webview.setAttribute('src', 'about:blank');
            }
        });

        this.webview.addEventListener('did-navigate', (e) => {
            if (this.id === BrowserTabs.activeTabId) {
                document.getElementById('url-input').value = e.url;
            }
        });
     
    }

    loadURL(url) {
        try {
            console.log('Loading URL:', url);
            if (!url.includes('://')) {
                url = 'https://www.google.com/search?q=' + encodeURIComponent(url);
            }
            this.webview.loadURL(url);
        } catch (error) {
            console.error('Failed to load URL:', error);
        }
    }

    goBack() {
        if (this.webview.canGoBack()) {
            this.webview.goBack();
        }
    }

    goForward() {
        if (this.webview.canGoForward()) {
            this.webview.goForward();
        }
    }

    refresh() {
        const button = document.getElementById('refresh-button');
        button.textContent = '×';
        this.webview.reload();
        
        const resetButton = () => {
            button.textContent = '↻';
        };

        this.webview.addEventListener('did-stop-loading', resetButton, { once: true });
        this.webview.addEventListener('did-fail-load', resetButton, { once: true });
    }
}

class BrowserTabs {
    static tabs = new Map();
    static activeTabId = null;

    static initialize() {
        // Create first tab
        this.createTab('about:blank');

        // Setup new tab button
        document.getElementById('new-tab').addEventListener('click', () => {
            this.createTab();
        });

        // Setup window controls
        document.getElementById('minimize-button').addEventListener('click', () => {
            ipcRenderer.send('minimize-window');
        });

        document.getElementById('close-button').addEventListener('click', () => {
            ipcRenderer.send('close-window');
        });

        document.getElementById('pin-button').addEventListener('click', () => {
            ipcRenderer.send('toggle-pin');
        });

        document.getElementById('fullscreen-button').addEventListener('click', () => {
            ipcRenderer.send('toggle-fullscreen');
        });

        ipcRenderer.on('pin-status-changed', (event, isPinned) => {
            const pinButton = document.getElementById('pin-button');
            if (isPinned) {
                pinButton.classList.add('active');
            } else {
                pinButton.classList.remove('active');
            }
        });

        document.getElementById('opacity-slider').addEventListener('input', (e) => {
            ipcRenderer.send('set-opacity', e.target.value);
        });

        // Pin button and opacity menu
        const pinButton = document.getElementById('pin-button');
        const opacityMenu = document.querySelector('.hover-menu');

        pinButton.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent event from bubbling to document
            opacityMenu.classList.toggle('show');
        });

        // Handle pin status change
        ipcRenderer.on('pin-status-changed', (event, isPinned) => {
            if (isPinned) {
                pinButton.classList.add('pinned');
                pinButton.title = 'Unpin window';
            } else {
                pinButton.classList.remove('pinned');
                pinButton.title = 'Pin window';
            }
        });
           ipcRenderer.on('reload-current-tab', () => {
            const tab = this.tabs.get(this.activeTabId);
            if (tab) {
                tab.refresh();
            }
        });

        // Close menu when clicking outside
        document.addEventListener('click', (e) => {
            if (!opacityMenu.contains(e.target) && !pinButton.contains(e.target)) {
                opacityMenu.classList.remove('show');
            }
        });

        // Prevent menu from closing when clicking inside it
        opacityMenu.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        // Setup quick menu
        document.querySelectorAll('.quick-link').forEach(button => {
            button.addEventListener('click', () => {
                const url = button.dataset.url;
                const activeTab = this.tabs.get(this.activeTabId);
                if (activeTab) {
                    activeTab.loadURL(url);
                } else {
                    this.createTab(url);
                }
            });
        });

        // Setup refresh button
        document.getElementById('refresh-button').addEventListener('click', () => {
            const activeTab = this.tabs.get(this.activeTabId);
            if (activeTab) {
                activeTab.refresh();
            }
        });

        // Setup navigation buttons
        document.getElementById('back-button').addEventListener('click', () => {
            const activeTab = this.tabs.get(this.activeTabId);
            if (activeTab) {
                activeTab.goBack();
            }
        });

        document.getElementById('forward-button').addEventListener('click', () => {
            const activeTab = this.tabs.get(this.activeTabId);
            if (activeTab) {
                activeTab.goForward();
            }
        });

        // Setup URL bar
        const urlInput = document.getElementById('url-input');
        const goButton = document.getElementById('go-button');

        const loadURL = () => {
            let url = urlInput.value.trim();
            if (!url) return;

            if (!url.includes('://')) {
                if (url.includes('.')) {
                    url = 'https://' + url;
                } else {
                    url = 'https://www.google.com/search?q=' + encodeURIComponent(url);
                }
            }

            const activeTab = this.tabs.get(this.activeTabId);
            if (activeTab) {
                activeTab.loadURL(url);
            }
        };

        goButton.addEventListener('click', loadURL);
        urlInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                loadURL();
            }
        });
    }

    static createTab(url) {
        const tab = new Tab(url);

        // Add tab button to tabs bar
        const newTabButton = document.getElementById('new-tab');
        document.getElementById('tabs').insertBefore(tab.button, newTabButton);

        // Add webview to container
        document.getElementById('webviews').appendChild(tab.webview);

        // Store tab
        this.tabs.set(tab.id, tab);

        // Activate new tab
        this.activateTab(tab.id);

        return tab.id;
    }

    static closeTab(tabId) {
        const tab = this.tabs.get(tabId);
        if (!tab) return;

        // Remove elements
        tab.button.remove();
        tab.webview.remove();

        // Remove from tabs map
        this.tabs.delete(tabId);

        // If this was the active tab, activate another tab
        if (tabId === this.activeTabId) {
            const remainingTabs = Array.from(this.tabs.keys());
            if (remainingTabs.length > 0) {
                this.activateTab(remainingTabs[remainingTabs.length - 1]);
            } else {
                // If no tabs left, create a new one
                this.createTab();
            }
        }
    }

    static activateTab(tabId) {
        // Deactivate current tab
        if (this.activeTabId) {
            const currentTab = this.tabs.get(this.activeTabId);
            if (currentTab) {
                currentTab.button.classList.remove('active');
                currentTab.webview.classList.remove('active');
            }
        }

        // Activate new tab
        const newTab = this.tabs.get(tabId);
        if (newTab) {
            newTab.button.classList.add('active');
            newTab.webview.classList.add('active');
            let currentURL;
            newTab.webview.addEventListener('dom-ready', () => {
                currentURL = newTab.webview.getURL();
                if (currentURL) {
                    document.getElementById('url-input').value = currentURL;
                }
            });
            
            this.activeTabId = tabId;
        }
    }
}

function addQuickLink(url, title) {
    const button = document.createElement('button');
    button.className = 'quick-link';
    button.textContent = title;
    button.dataset.url = url;
    button.addEventListener('click', () => {
        const activeTab = BrowserTabs.tabs.get(BrowserTabs.activeTabId);
        if (activeTab) {
            activeTab.loadURL(url);
        } else {
            BrowserTabs.createTab(url);
        }
    });
    
    const quickLinks = document.getElementById('quick-links');
    quickLinks.appendChild(button);
    
    // Lưu quick links vào localStorage
    const links = Array.from(quickLinks.children).map(btn => ({
        url: btn.dataset.url,
        title: btn.textContent
    }));
    localStorage.setItem('quickLinks', JSON.stringify(links));
}

// Load saved quick links
function loadSavedQuickLinks() {
    const savedLinks = localStorage.getItem('quickLinks');
    if (savedLinks) {
        const links = JSON.parse(savedLinks);
        const quickLinks = document.getElementById('quick-links');
        quickLinks.innerHTML = ''; // Clear default links
        links.forEach(link => {
            addQuickLink(link.url, link.title);
        });
    }
}

document.getElementById('add-quick-link').addEventListener('click', () => {
    const urlInput = document.createElement('input');
    urlInput.type = 'text';
    urlInput.placeholder = 'Enter website URL:';
    
    const buttonsContainer = document.createElement('div');
    buttonsContainer.classList.add('buttons');
    
    const okButton = document.createElement('button');
    okButton.textContent = 'OK';
    const cancelButton = document.createElement('button');
    cancelButton.textContent = 'Cancel';
    
    buttonsContainer.append(okButton, cancelButton);
    
    const dialog = document.createElement('div');
    dialog.append(urlInput, buttonsContainer);
    dialog.classList.add('dialog');
    document.body.appendChild(dialog);
    
    urlInput.focus();
    
    const handleAddLink = () => {
        const url = urlInput.value.trim();
        if (url) {
            const titleInput = document.createElement('input');
            titleInput.type = 'text';
            titleInput.placeholder = 'Enter link title:';
            
            const titleButtons = document.createElement('div');
            titleButtons.classList.add('buttons');
            
            const titleOkButton = document.createElement('button');
            titleOkButton.textContent = 'OK';
            const titleCancelButton = document.createElement('button');
            titleCancelButton.textContent = 'Cancel';
            
            titleButtons.append(titleOkButton, titleCancelButton);
            
            dialog.innerHTML = '';
            dialog.append(titleInput, titleButtons);
            
            titleInput.focus();
            
            const handleAddTitle = () => {
                const title = titleInput.value.trim();
                if (title) {
                    addQuickLink(url, title);
                }
                dialog.remove();
            };
            
            titleOkButton.addEventListener('click', handleAddTitle);
            titleCancelButton.addEventListener('click', () => dialog.remove());
            titleInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') handleAddTitle();
            });
        } else {
            dialog.remove();
        }
    };
    
    okButton.addEventListener('click', handleAddLink);
    cancelButton.addEventListener('click', () => dialog.remove());
    urlInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleAddLink();
    });
});

// Thêm xử lý Enter cho URL input
document.getElementById('url-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const url = e.target.value.trim();
        if (url) {
            const activeTab = BrowserTabs.tabs.get(BrowserTabs.activeTabId);
            if (activeTab) {
                activeTab.loadURL(url);
            } else {
                BrowserTabs.createTab(url);
            }
        }
    }
});

// Load saved quick links when page loads
document.addEventListener('DOMContentLoaded', () => {
    loadSavedQuickLinks();
    BrowserTabs.initialize();
});

// Extensions Management
const extensionsDialog = document.getElementById('extensions-dialog');
const extensionsList = document.querySelector('.extensions-list');
const installExtensionBtn = document.getElementById('install-extension');
const extensionFileInput = document.getElementById('extension-file');
const manageExtensionsBtn = document.getElementById('manage-extensions');
const closeDialogBtn = document.querySelector('.close-dialog');

// Hiển thị dialog quản lý extensions
manageExtensionsBtn.addEventListener('click', () => {
    extensionsDialog.style.display = 'block';
    loadExtensionsList();
});

// Đóng dialog
closeDialogBtn.addEventListener('click', () => {
    extensionsDialog.style.display = 'none';
});

// Load danh sách extensions
async function loadExtensionsList() {
    const extensions = await ipcRenderer.invoke('get-extensions');
    extensionsList.innerHTML = '';
    
    extensions.forEach(ext => {
        const extElement = document.createElement('div');
        extElement.className = 'extension-item';
        extElement.innerHTML = `
            <span>${ext.name}</span>
            <button onclick="uninstallExtension('${ext.id}')">Remove</button>
        `;
        extensionsList.appendChild(extElement);
    });
}

// Cài đặt extension mới
installExtensionBtn.addEventListener('click', () => {
    extensionFileInput.click();
});

extensionFileInput.addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (file) {
        try {
            const result = await ipcRenderer.invoke('install-extension', file.path);
            if (result.success) {
                loadExtensionsList();
            } else {
                alert('Failed to install extension: ' + result.error);
            }
        } catch (err) {
            alert('Error installing extension: ' + err.message);
        }
    }
});

// Gỡ cài đặt extension
async function uninstallExtension(extensionId) {
    try {
        const result = await ipcRenderer.invoke('uninstall-extension', extensionId);
        if (result.success) {
            loadExtensionsList();
        } else {
            alert('Failed to uninstall extension: ' + result.error);
        }
    } catch (err) {
        alert('Error uninstalling extension: ' + err.message);
    }
}

