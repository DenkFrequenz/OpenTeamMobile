/* Local noVNC integration: optional codecs cannot block app or VNC startup. */
export function probeH264(config, data, api = globalThis, timeoutMs = 1500) {
    if (!api.VideoDecoder || !api.EncodedVideoChunk) return Promise.resolve(false);
    return new Promise((resolve) => {
        let decoder;
        let finished = false;
        let gotFrame = false;
        const finish = (supported) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            if (decoder && decoder.state !== 'closed') {
                try { decoder.close(); } catch (_) { /* Already released. */ }
            }
            resolve(supported);
        };
        const timer = setTimeout(() => finish(false), timeoutMs);
        void (async () => {
            try {
                const support = await api.VideoDecoder.isConfigSupported(config);
                // A late platform callback must not create another decoder.
                if (finished) return;
                if (!support.supported) { finish(false); return; }
                decoder = new api.VideoDecoder({
                    output: (frame) => {
                        gotFrame = true;
                        frame.close();
                    },
                    error: () => finish(false),
                });
                decoder.configure(config);
                decoder.decode(new api.EncodedVideoChunk({ timestamp: 0, type: 'key', data }));
                await decoder.flush();
                finish(gotFrame);
            } catch (_) {
                finish(false);
            }
        })();
    });
}
