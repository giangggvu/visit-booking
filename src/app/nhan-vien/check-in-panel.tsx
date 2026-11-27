"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { checkInAction } from "@/app/actions/staff";
import { FormMessage, SubmitButton } from "@/components/form";
import { Button } from "@/components/ui";

// BarcodeDetector is available in Chromium on Android/ChromeOS/macOS; elsewhere we fall back to typing.
type Detector = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

export function CheckInPanel() {
  const [state, action] = useActionState(checkInAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [canScan, setCanScan] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  useEffect(() => {
    // Feature detection has to run in the browser, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanScan("BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia);
  }, []);

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      inputRef.current?.focus();
    }
  }, [state]);

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    const Ctor = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
    const detector = new Ctor({ formats: ["qr_code"] });

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        while (!stopped) {
          const codes = await detector.detect(video);
          if (codes[0]?.rawValue) {
            inputRef.current!.value = codes[0].rawValue;
            setScanning(false);
            formRef.current?.requestSubmit();
            break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setScanError("Không mở được camera. Bạn hãy nhập mã bằng tay.");
        setScanning(false);
      }
    })();

    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scanning]);

  return (
    <div className="flex flex-col gap-4">
      <form ref={formRef} action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor="checkin-code" className="text-lg font-semibold">
            Mã lịch của khách
          </label>
          <input
            ref={inputRef}
            id="checkin-code"
            name="code"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="Ví dụ: K7QM2P"
            defaultValue={state?.ok ? "" : state?.values?.code}
            className="min-h-16 rounded-xl border-2 border-line bg-paper px-4 font-mono text-2xl uppercase tracking-widest placeholder:font-sans placeholder:text-lg placeholder:normal-case placeholder:tracking-normal placeholder:text-muted"
          />
        </div>
        <SubmitButton className="min-h-16" pendingText="Đang kiểm tra…">
          Check-in
        </SubmitButton>
        {canScan && (
          <Button type="button" variant="secondary" className="min-h-16" onClick={() => setScanning((s) => !s)}>
            {scanning ? "Tắt camera" : "Quét mã QR"}
          </Button>
        )}
      </form>
      {scanning && (
        <video
          ref={videoRef}
          className="w-full max-w-sm rounded-xl border-2 border-line"
          muted
          playsInline
          aria-label="Camera quét mã QR"
        />
      )}
      {scanError && (
        <p role="alert" className="text-lg font-semibold text-danger">
          {scanError}
        </p>
      )}
      <FormMessage state={state} />
    </div>
  );
}
