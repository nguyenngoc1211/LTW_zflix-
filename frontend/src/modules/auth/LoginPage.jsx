// Trang login người dùng: xử lý bước mật khẩu và challenge MFA nếu server yêu cầu.
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";

// Đọc trạng thái auth để chuyển hướng sau khi có phiên hợp lệ.
const LoginPage = () => {
  const { user, loading, login, verifyMfa } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return <div className="grid min-h-screen place-items-center text-slate-600">Đang kiểm tra phiên đăng nhập...</div>;
  }

  if (!loading && user) {
    return <Navigate to={["admin", "moderator"].includes(user.role) ? "/admin/community-hub" : "/"} replace />;
  }

  // Chưa có challenge thì gửi mật khẩu; có challenge thì gửi mã MFA, sau đó mới điều hướng.
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const result = mfaChallenge
        ? { user: await verifyMfa(mfaChallenge, mfaCode) }
        : await login(email, password);
      if (result.mfaRequired) {
        setMfaChallenge(result.challengeToken);
        setPassword("");
        return;
      }
      const loggedInUser = result.user;
      const requestedPath = location.state?.from;
      const destination =
        requestedPath?.startsWith("/admin") && loggedInUser.role === "admin"
          ? requestedPath
          : ["admin", "moderator"].includes(loggedInUser.role)
            ? "/admin/community-hub"
            : "/";
      navigate(destination, { replace: true });
    } catch (requestError) {
      setError(requestError.message || "Không thể đăng nhập");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <section className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <p className="text-sm font-semibold uppercase tracking-widest text-red-600">ZFLIX</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Đăng nhập</h1>
        <p className="mt-2 text-sm text-slate-500">
          {mfaChallenge
            ? "Nhập mã xác thực (TOTP) hoặc mã khôi phục."
            : "Dùng email và mật khẩu để tiếp tục."}
        </p>
        {(new URLSearchParams(location.search).has("passwordChanged") || location.state?.passwordReset) && (
          <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800" role="status">
            Đã cập nhật mật khẩu. Vui lòng đăng nhập lại.
          </p>
        )}
        {location.state?.registered && (
          <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800" role="status">
            Đã tạo tài khoản. Vui lòng đăng nhập.
          </p>
        )}

        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          {mfaChallenge ? (
            <label className="block text-sm font-medium text-slate-700">
              Mã xác thực hoặc mã khôi phục
              <input
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                type="text"
                autoComplete="one-time-code"
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value)}
                required
                autoFocus
              />
            </label>
          ) : (
            <>
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Mật khẩu
                <input
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>
            </>
          )}
          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          <button
            className="w-full rounded-lg bg-red-600 px-4 py-2.5 font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Đang đăng nhập..." : mfaChallenge ? "Xác nhận mã" : "Đăng nhập"}
          </button>
          {mfaChallenge && (
            <button
              className="w-full text-sm font-medium text-slate-600 hover:text-slate-900"
              type="button"
              onClick={() => {
                setMfaChallenge(null);
                setMfaCode("");
                setError("");
              }}
            >
              Quay lại đăng nhập bằng mật khẩu
            </button>
          )}
        </form>
        {!mfaChallenge && (
          <div className="mt-5 space-y-2 text-center text-sm">
            <p><Link className="font-medium text-red-600 hover:underline" to="/forgot-password">Quên mật khẩu?</Link></p>
            <p>Chưa có tài khoản? <Link className="font-medium text-red-600 hover:underline" to="/register">Đăng ký ngay</Link></p>
          </div>
        )}
      </section>
    </main>
  );
};

export default LoginPage;
