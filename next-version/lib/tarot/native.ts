// The Android app (android-tarot/) runs these pages in a WebView, where
// window.print() does nothing and a download goes nowhere. It exposes this
// bridge in their place (MainActivity.Bridge); on the web it is undefined.

interface TarotApp {
  /** Opens the system print dialog, which can also save a PDF. */
  print(jobName: string): void;
  /** Hands a PNG, base64 without the data: prefix, to the share sheet. */
  shareImage(base64Png: string, fileName: string): void;
}

export function tarotApp(): TarotApp | undefined {
  return (window as Window & { TarotApp?: TarotApp }).TarotApp;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
