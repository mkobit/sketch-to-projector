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
            <h1 class="brand-title">Sketch to Projector</h1>
            <p class="brand-sub">${mockMode ? "Projector simulation" : "Drawing studio"}</p>
          </div>
        </div>
        <div class="header-actions">
          <button id="btn-install" type="button" class="btn hidden" title="Install app">${icons.install}<span>Install</span></button>
          <button id="btn-kid-mode" type="button" class="btn">${icons.kid}<span>Kid view</span></button>
          <button id="btn-theme" type="button" class="btn btn-icon" aria-label="Dark theme" aria-pressed="false">${icons.moon}</button>
          <span id="ble-pill" class="pill" role="status"><span class="dot"></span><span id="ble-pill-text">Disconnected</span></span>
          <button id="btn-connect" type="button" class="btn btn-primary">${icons.bluetooth}<span>${mockMode ? "Connect mock" : "Connect projector"}</span></button>
          <button id="btn-disconnect" type="button" class="btn btn-danger hidden"><span>Disconnect</span></button>
        </div>
      </div>
    </header>
    <div id="ble-warn" class="warning-banner ${bleSupported ? "hidden" : ""}">
      <div class="warning-banner-inner">
        <span>To connect a projector, open Sketch to Projector in Chrome on Android over HTTPS. You can still preview and export drawings here.</span>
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
      btnTheme.setAttribute("aria-pressed", String(dark));
    },
    setKidMode(active: boolean) {
      btnKidMode.classList.toggle("active", active);
      btnKidMode.querySelector("span")!.textContent = active
        ? "Studio view"
        : "Kid view";
    },
    setInstallAvailable(available: boolean) {
      btnInstall.classList.toggle("hidden", !available);
    },
    setBleStatus(connected: boolean, name?: string) {
      pill.classList.toggle("connected", connected);
      pillText.textContent = connected ? name || "Connected" : "Disconnected";
      const previous = connected ? btnConnect : btnDisconnect;
      const next = connected ? btnDisconnect : btnConnect;
      const restoreFocus = document.activeElement === previous;
      btnConnect.classList.toggle("hidden", connected);
      btnDisconnect.classList.toggle("hidden", !connected);
      if (restoreFocus) next.focus({ preventScroll: true });
    },
    setProjectorBusy(connecting: boolean, busy: boolean) {
      btnConnect.setAttribute(
        "aria-disabled",
        String(!bleSupported || connecting || busy),
      );
      btnConnect.querySelector("span")!.textContent = connecting
        ? "Connecting…"
        : mockMode
          ? "Connect mock"
          : "Connect projector";
      btnDisconnect.setAttribute("aria-disabled", String(busy));
    },
  };
}
