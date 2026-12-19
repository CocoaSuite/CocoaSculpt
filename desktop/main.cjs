const { app, BrowserWindow, dialog } = require("electron");
app.whenReady().then(() => {
  const w = new BrowserWindow({
    width: 1480,
    height: 920,
    backgroundColor: "#222222",
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  w.webContents.on("will-prevent-unload", (e) => {
    if (
      dialog.showMessageBoxSync(w, {
        type: "warning",
        message: "Close with unsaved changes?",
        buttons: ["Keep editing", "Discard"],
      }) === 1
    )
      e.preventDefault();
  });
  w.loadFile("CocoaSculpt.html");
});
app.on("window-all-closed", () => app.quit());
