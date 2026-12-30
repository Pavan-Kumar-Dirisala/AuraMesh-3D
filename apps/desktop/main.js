const { app, BrowserWindow, desktopCapturer, session } = require('electron');
const URL = process.env.ECHOGRID_URL || 'https://auramesh.onrender.com';
app.whenReady().then(() => {
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    if (!request.securityOrigin.startsWith(new globalThis.URL(URL).origin)) return callback({});
    desktopCapturer.getSources({ types: ['screen'] }).then(s => callback({ video: s[0], audio: 'loopback' }), () => callback({}));
  });
  new BrowserWindow({ width: 480, height: 860, title: 'EchoGrid', autoHideMenuBar: true }).loadURL(`${URL}/?view=host`);
});
app.on('window-all-closed', () => app.quit());
