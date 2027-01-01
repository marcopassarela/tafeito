"use client";

import { useEffect } from "react";

let lockCount = 0;
let previousBodyStyle = "";
let previousHtmlOverflow = "";
let previousScrollY = 0;

function acquireScrollLock() {
  if (lockCount === 0) {
    previousScrollY = window.scrollY;
    previousBodyStyle = document.body.style.cssText;
    previousHtmlOverflow = document.documentElement.style.overflow;

    document.documentElement.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${previousScrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";
  }

  lockCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);

    if (lockCount === 0) {
      document.body.style.cssText = previousBodyStyle;
      document.documentElement.style.overflow = previousHtmlOverflow;
      window.scrollTo(0, previousScrollY);
    }
  };
}

export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    return acquireScrollLock();
  }, [locked]);
}