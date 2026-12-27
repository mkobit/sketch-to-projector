import { icons } from "./icons";

export interface HeaderHandlers {
  onToggleTheme: () => void;
  onToggleKidMode: () => void;
  onInstallApp: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
}

export function createHeader(
  bleSupported: boolean,
  mockMode: boolean,
  handlers: HeaderHandlers,
) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <header class="header">
      <div class="header-inner">
        <div class="brand">
          <div class="brand-icon">${icons.pen}</div>
          <div>
            <h1 class="brand-title">Sketch to Projector${mockMode ? " (Mock)" : ""}</h1>
            <p class="brand-sub">Open Web Bluetooth Step-by-Step Drawing Studio</p>
          </div>
        </div>
        <div class="header-actions">
          <button id="btn-install" type="button" class="btn hidden" title="Install App">${icons.install}<span>Install</span></button>
          <button id="btn-kid-mode" type="button" class="btn" title="Toggle Kid View">${icons.kid}<span>Kid View</span></button>
          <button id="btn-theme" type="button" class="btn btn-icon" title="Toggle Dark Mode">${icons.moon}</button>
          <span id="ble-pill" class="pill"><span class="dot"></span><span id="ble-pill-text">Not Connected</span></span>
          <button id="btn-connect" type="button" class="btn btn-primary">${icons.bluetooth}<span>${mockMode ? "Connect Mock" : "Connect Projector"}</span></button>
          <button id="btn-disconnect" type="button" class="btn btn-danger hidden"><span>Disconnect</span></button>
        </div>
      </div>
    </header>
    <div id="ble-warn" class="warning-banner ${bleSupported ? "hidden" : ""}">
      <div class="warning-banner-inner">
        <span><strong>Web Bluetooth is not active in this browser.</strong> You can preview and export step PNGs/SVGs here; open over HTTPS or localhost in Chrome/Edge (Android/desktop) or Bluefy (iOS) to project over BLE.</span>
      </div>
    </div>
  `;

  const btnInstall = wrapper.querySelector<HTMLButtonElement>("#btn-install")!;
  const btnKidMode = wrapper.querySelector<HTMLButtonElement>("#btn-kid-mode")!;
  const btnTheme = wrapper.querySelector<HTMLButtonElement>("#btn-theme")!;
  const btnConnect = wrapper.querySelector<HTMLButtonElement>("#btn-connect")!;
  const btnDisconnect =
    wrapper.querySelector<HTMLButtonElement>("#btn-disconnect")!;
  const pill = wrapper.querySelector<HTMLSpanElement>("#ble-pill")!;
  const pillText = wrapper.querySelector<HTMLSpanElement>("#ble-pill-text")!;

  btnInstall.addEventListener("click", handlers.onInstallApp);
  btnKidMode.addEventListener("click", handlers.onToggleKidMode);
  btnTheme.addEventListener("click", handlers.onToggleTheme);
  btnConnect.addEventListener("click", handlers.onConnect);
  btnDisconnect.addEventListener("click", handlers.onDisconnect);

  return {
    element: wrapper,
    setThemeIcon(dark: boolean) {
      btnTheme.innerHTML = dark ? icons.sun : icons.moon;
    },
    setKidMode(active: boolean) {
      btnKidMode.classList.toggle("active", active);
      btnKidMode.querySelector("span")!.textContent = active
        ? "Studio View"
        : "Kid View";
    },
    setInstallAvailable(available: boolean) {
      btnInstall.classList.toggle("hidden", !available);
    },
    setBleStatus(connected: boolean, name?: string) {
      pill.classList.toggle("connected", connected);
      pillText.textContent = connected ? name || "Connected" : "Not Connected";
      btnConnect.classList.toggle("hidden", connected);
      btnDisconnect.classList.toggle("hidden", !connected);
    },
  };
}
