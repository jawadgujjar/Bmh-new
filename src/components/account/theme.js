"use client";

import { ConfigProvider, App, theme } from "antd";

// Dark antd theme tuned to the site's black + orange palette
const portalTheme = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: "#ff8c00",
    colorInfo: "#ff8c00",
    colorBgContainer: "#141414",
    colorBgElevated: "#161616",
    colorBorder: "rgba(255,255,255,0.12)",
    colorText: "#f2f2f2",
    borderRadius: 12,
    controlHeight: 46,
    fontSize: 14,
    fontFamily: "var(--font-geist-sans), Arial, Helvetica, sans-serif",
  },
  components: {
    Input: { activeShadow: "0 0 0 3px rgba(255,140,0,0.15)" },
    Select: { optionSelectedBg: "rgba(255,140,0,0.15)" },
    Form: { labelColor: "rgba(255,255,255,0.75)", verticalLabelPadding: "0 0 6px" },
  },
};

export default function PortalTheme({ children }) {
  return (
    <ConfigProvider theme={portalTheme}>
      <App>{children}</App>
    </ConfigProvider>
  );
}
