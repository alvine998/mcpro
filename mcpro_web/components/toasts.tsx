"use client";

import { Toaster } from "react-hot-toast";

export function Toasts() {
  return <Toaster position="top-right" gutter={10}
    toastOptions={{ duration: 4400, className: "midland-toast" }} />;
}
