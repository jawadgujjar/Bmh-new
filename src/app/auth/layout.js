// Staff login pages (/auth/login, /auth/signin) must not show up in Google.
export const metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }) {
  return children;
}
