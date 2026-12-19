import type { Metadata } from "next";
import { Cabin } from "next/font/google";
import "./globals.css";
import { PropsWithChildren } from "react";
import { SpeechProvider } from "@/providers/speech-provider";

const font = Cabin({
  subsets: ["latin"],
  style: "normal",
  weight: "400",
});

export const metadata: Metadata = {
  title: "Daniel — Real-Time Tech & HR Interviewer",
  description:
    "Live talking-avatar Software Tech & HR mock interviewer powered 100% by free open-source local models (Ollama, Whisper, Kokoro-82M, wav2vec2).",
  icons: {
    icon: "/app-logo.svg",
  },
};

export default function RootLayout(props: Readonly<PropsWithChildren>) {
  const { children } = props;
  return (
    <html lang="en" className="dark">
      <body className={`${font.className} bg-neutral-950 text-neutral-100`}>
        <SpeechProvider>
          <main className="w-full h-screen overflow-hidden">{children}</main>
        </SpeechProvider>
      </body>
    </html>
  );
}
