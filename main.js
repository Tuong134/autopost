const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

// Import and start Express server automatically
require('./server.js');

// Auto-updater Configuration
autoUpdater.autoDownload = true;

autoUpdater.on('update-available', (info) => {
  console.log('Phát hiện bản cập nhật mới. Đang tải xuống...');
});

autoUpdater.on('update-downloaded', (info) => {
  dialog.showMessageBox({
    type: 'info',
    title: 'Bản cập nhật sẵn sàng',
    message: `Phiên bản mới (${info.version}) đã được tải xuống hoàn tất. Khởi động lại ứng dụng ngay để áp dụng cập nhật?`,
    buttons: ['Khởi động lại ngay', 'Để sau']
  }).then((result) => {
    if (result.response === 0) {
      autoUpdater.quitAndInstall();
    }
  });
});

autoUpdater.on('error', (err) => {
  console.error('Lỗi kiểm tra cập nhật:', err);
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1300,
    height: 900,
    title: "AI Content Autoposter",
    icon: path.join(__dirname, 'public', 'icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // Load local express server
  win.loadURL('http://localhost:3000');

  // Prevent default window navigation for external links and open in system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Hide the default menu bar
  win.setMenuBarVisibility(false);
}

app.whenReady().then(() => {
  createWindow();

  // Tự động kiểm tra bản cập nhật mới
  try {
    autoUpdater.checkForUpdatesAndNotify();
  } catch (err) {
    console.error('Failed to initiate update check:', err.message);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
