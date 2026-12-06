function isIos(): boolean {
  const iPadOnDesktopUserAgent = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || iPadOnDesktopUserAgent;
}

function isStandalone(): boolean {
  const legacyStandalone = 'standalone' in navigator && navigator.standalone === true;
  return window.matchMedia('(display-mode: standalone)').matches || legacyStandalone;
}

// iOS only delivers web push to apps added to the Home Screen.
export function needsHomeScreenInstall(): boolean {
  return isIos() && !isStandalone();
}
