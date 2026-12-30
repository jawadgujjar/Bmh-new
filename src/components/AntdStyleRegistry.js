"use client";
// Puts antd's CSS-in-JS styles into the server HTML (so antd cards, buttons,
// inputs and FAQs arrive styled, with no flash or layout shift), based on
// @ant-design/nextjs-registry.
//
// One difference from the stock AntdRegistry: Next.js inserts the <style> after
// the page's own stylesheets, which would let antd's defaults override our CSS
// modules. In the browser antd normally *prepends* its styles to <head>, so our
// CSS wins. The tiny inline script below moves the server <style> to the top of
// <head> the moment it is parsed (before first paint), keeping exactly that
// order, so the site looks the same as before, just without the jump.
import React, { useState } from "react";
import { useServerInsertedHTML } from "next/navigation";
import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";

const MOVE_TO_HEAD_START =
  "(function(){var s=document.getElementById('antd-cssinjs');var h=document.head;if(s&&h&&h.firstChild!==s){h.insertBefore(s,h.firstChild);}})();";

export default function AntdStyleRegistry({ children }) {
  const [cache] = useState(() => createCache());

  useServerInsertedHTML(() => {
    const styleText = extractStyle(cache, { plain: true, once: true });
    if (!styleText || styleText.includes('.data-ant-cssinjs-cache-path{content:"";}')) {
      return null;
    }
    return (
      <>
        <style
          id="antd-cssinjs"
          data-rc-order="prepend"
          data-rc-priority="-1000"
          dangerouslySetInnerHTML={{ __html: styleText }}
        />
        <script dangerouslySetInnerHTML={{ __html: MOVE_TO_HEAD_START }} />
      </>
    );
  });

  return <StyleProvider cache={cache}>{children}</StyleProvider>;
}
