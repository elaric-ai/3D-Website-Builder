export default class SwitchableStream extends TransformStream {
  private _controller: TransformStreamDefaultController | null = null;
  private _currentReader: ReadableStreamDefaultReader | null = null;
  private _switches = 0;
  private _closed = false;

  constructor() {
    let controllerRef: TransformStreamDefaultController | undefined;

    super({
      start(controller) {
        controllerRef = controller;
      },
    });

    if (controllerRef === undefined) {
      throw new Error('Controller not properly initialized');
    }

    this._controller = controllerRef;
  }

  async switchSource(newStream: ReadableStream) {
    if (this._currentReader) {
      await this._currentReader.cancel();
    }

    this._currentReader = newStream.getReader();

    this._pumpStream();

    this._switches++;
  }

  private async _pumpStream() {
    if (!this._currentReader || !this._controller) {
      throw new Error('Stream is not properly initialized');
    }

    try {
      while (true) {
        const { done, value } = await this._currentReader.read();

        if (done) {
          console.log('[SWITCHABLE-STREAM] Source stream ended');
          break;
        }

        this._controller.enqueue(value);
      }
    } catch (error) {
      console.error('[SWITCHABLE-STREAM] Error during pump:', error);
      this._controller.error(error);
    }
  }

  close() {
    if (this._closed) {
      console.log('[SWITCHABLE-STREAM] Already closed, skipping');
      return;
    }
    
    console.log('[SWITCHABLE-STREAM] Closing stream');
    this._closed = true;
    
    if (this._currentReader) {
      this._currentReader.cancel().catch(err => {
        console.error('[SWITCHABLE-STREAM] Error canceling reader:', err);
      });
      this._currentReader = null;
    }

    // TransformStreamDefaultController doesn't have a close() method
    // The stream will close automatically when we stop enqueuing data
    // We can terminate it to force close
    try {
      if (this._controller) {
        console.log('[SWITCHABLE-STREAM] Terminating controller');
        this._controller.terminate();
        console.log('[SWITCHABLE-STREAM] ✅ Controller terminated successfully');
      }
    } catch (error) {
      // Controller may already be terminated
      console.log('[SWITCHABLE-STREAM] Controller already terminated or error:', error);
    }
  }

  get switches() {
    return this._switches;
  }
}
