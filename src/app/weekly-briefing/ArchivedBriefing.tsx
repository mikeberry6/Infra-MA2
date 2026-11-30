"use client";

import { useEffect, useRef } from "react";
import styles from "./briefing.module.css";

export default function ArchivedBriefing({ html, title }: { html: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    let observer: ResizeObserver | undefined;
    function measure() {
      observer?.disconnect();
      const body = element?.contentDocument?.body;
      if (!body?.firstElementChild || !element) return;
      const resize = () => { element.style.height = `${Math.ceil(body.getBoundingClientRect().height)}px`; };
      resize();
      observer = new ResizeObserver(resize);
      observer.observe(body);
    }
    measure();
    element.addEventListener("load", measure);
    return () => {
      element.removeEventListener("load", measure);
      observer?.disconnect();
    };
  }, [html]);

  return <>
    <h1 className="sr-only">{title}</h1>
    <iframe ref={frame} className={styles.originalFrame} title={title}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={html.replace("<head>", '<head><base target="_blank">')} />
  </>;
}
