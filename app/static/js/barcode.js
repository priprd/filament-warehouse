class BarcodeScanner {
  constructor() {
    this.inputId = null;
    this.stream = null;
    this.controls = null;
    this.scanTimer = null;
    this.detector = null;
    this.zxingPromise = null;
    this.sessionId = 0;
  }

  async open(inputId) {
    this.stop();
    this.inputId = inputId;
    const sessionId = ++this.sessionId;
    openModal('barcode-modal');
    const video = document.getElementById('barcode-camera');
    const status = document.getElementById('barcode-scanner-status');
    status.textContent = 'Starting camera…';

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is unavailable. Use HTTPS or localhost, or choose a photo.');
      }

      if ('BarcodeDetector' in window) {
        if (typeof BarcodeDetector.getSupportedFormats === 'function') {
          const supported = await BarcodeDetector.getSupportedFormats();
          if (!this.isActive(sessionId)) return;
          const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf']
            .filter((format) => supported.includes(format));
          if (formats.length) this.detector = new BarcodeDetector({ formats });
        }
      }

      if (this.detector) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });
        if (!this.isActive(sessionId)) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        this.stream = stream;
        video.srcObject = this.stream;
        await video.play();
        if (!this.isActive(sessionId)) return;
        status.textContent = 'Point the camera at the barcode.';
        this.scanWithNativeDetector(video, sessionId);
        return;
      }

      status.textContent = 'Loading barcode reader…';
      const ZXingBrowser = await this.loadZXing();
      if (!this.isActive(sessionId)) return;
      const reader = new ZXingBrowser.BrowserMultiFormatReader();
      const controls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } }, audio: false },
        video,
        (result) => {
          if (result && this.isActive(sessionId)) this.complete(result.getText());
        }
      );
      if (!this.isActive(sessionId)) {
        controls.stop();
        return;
      }
      this.controls = controls;
      status.textContent = 'Point the camera at the barcode.';
    } catch (error) {
      if (!this.isActive(sessionId)) return;
      status.textContent = error.message || 'Could not start the camera. Choose a photo or enter the code manually.';
      showToast(status.textContent, 'warning');
    }
  }

  scanWithNativeDetector(video, sessionId) {
    const scan = async () => {
      if (!this.isActive(sessionId) || !this.stream || !this.detector) return;
      try {
        const codes = await this.detector.detect(video);
        if (!this.isActive(sessionId)) return;
        if (codes.length) {
          this.complete(codes[0].rawValue);
          return;
        }
      } catch (error) {
        console.warn('Barcode detection failed for this camera frame.', error);
      }
      this.scanTimer = window.setTimeout(scan, 250);
    };
    scan();
  }

  async decodeImage(file) {
    if (!file) return;
    this.stop();
    try {
      let value;
      if ('BarcodeDetector' in window) {
        const detector = this.detector || new BarcodeDetector();
        const image = await createImageBitmap(file);
        try {
          const codes = await detector.detect(image);
          value = codes[0]?.rawValue;
        } finally {
          image.close();
        }
      } else {
        const ZXingBrowser = await this.loadZXing();
        const reader = new ZXingBrowser.BrowserMultiFormatReader();
        const imageUrl = URL.createObjectURL(file);
        try {
          const image = new Image();
          image.src = imageUrl;
          await image.decode();
          const result = await reader.decodeFromImageElement(image);
          value = result.getText();
        } finally {
          URL.revokeObjectURL(imageUrl);
        }
      }

      if (!value) throw new Error('No barcode was found in that image. Try a clearer, closer photo.');
      this.complete(value);
    } catch (error) {
      showToast(error.message || 'Could not read the barcode from this image.', 'warning');
    }
  }

  loadZXing() {
    if (!this.zxingPromise) {
      this.zxingPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-zxing-browser]');
        if (window.ZXingBrowser) {
          resolve(window.ZXingBrowser);
          return;
        }
        const script = existing || document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/umd/zxing-browser.min.js';
        script.async = true;
        script.crossOrigin = 'anonymous';
        script.dataset.zxingBrowser = 'true';
        script.onload = () => window.ZXingBrowser
          ? resolve(window.ZXingBrowser)
          : reject(new Error('Barcode reader failed to load. Enter the code manually.'));
        script.onerror = () => reject(new Error('Barcode reader could not load. Check your internet connection or enter the code manually.'));
        if (!existing) document.head.appendChild(script);
      }).catch((error) => {
        this.zxingPromise = null;
        throw error;
      });
    }
    return this.zxingPromise;
  }

  complete(value) {
    const input = document.getElementById(this.inputId);
    if (!input || !value) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    closeModal('barcode-modal');
    showToast('Barcode scanned. Save the spool to keep it.', 'success');
  }

  isActive(sessionId) {
    return this.sessionId === sessionId;
  }

  stop() {
    this.sessionId += 1;
    window.clearTimeout(this.scanTimer);
    this.scanTimer = null;
    this.controls?.stop();
    this.controls = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.detector = null;
    const video = document.getElementById('barcode-camera');
    if (video) video.srcObject = null;
  }
}

const barcodeScanner = new BarcodeScanner();
