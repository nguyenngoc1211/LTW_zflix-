// Nguồn state đăng nhập cho React: khôi phục phiên, login/MFA, avatar và thu hồi phiên.
import { useEffect, useMemo, useState } from "react";
import {
  apiRequest,
  refreshSession,
  setAccessToken,
  setSessionInvalidHandler,
} from "../services/api.js";
import { AuthContext } from "./auth-context.js";

// Bọc ứng dụng; đầu vào children, cung cấp user/loading và các thao tác auth qua context.
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const clearInvalidSession = () => {
      if (active) setUser(null);
    };
    setSessionInvalidHandler(clearInvalidSession);
    // Tải lại trang vẫn có thể khôi phục user từ refresh cookie dù access token chỉ ở bộ nhớ.
    refreshSession()
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      setSessionInvalidHandler(null);
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      // Gửi file bằng FormData, nhận avatarUrl rồi cập nhật user đang hiển thị.
      async updateAvatar(file) {
        const form = new FormData();
        form.append('avatar', file);
        const result = await apiRequest('/api/v1/profile/avatar', { method: 'PUT', body: form });
        setUser((current) => current ? { ...current, avatarUrl: result.avatarUrl } : current);
        return result;
      },
      // Login thường: nếu server yêu cầu MFA thì chưa ghi user/token vào state.
      async login(email, password) {
        const data = await apiRequest(
          "/api/v1/auth/login",
          { method: "POST", body: JSON.stringify({ email, password }) },
          false,
        );
        if (data.mfaRequired) return data;
        setAccessToken(data.accessToken);
        setUser(data.user);
        return { user: data.user };
      },
      // Hoàn tất challenge MFA mới nhận access token và user.
      async verifyMfa(challengeToken, code) {
        const data = await apiRequest(
          "/api/v1/auth/mfa/verify",
          { method: "POST", body: JSON.stringify({ challengeToken, code }) },
          false,
        );
        setAccessToken(data.accessToken);
        setUser(data.user);
        return data.user;
      },
      // Dù request logout lỗi, UI vẫn xóa thông tin đăng nhập trong bộ nhớ.
      async logout() {
        try {
          await apiRequest("/api/v1/auth/logout", { method: "POST" }, false);
        } finally {
          setAccessToken(null);
          setUser(null);
        }
      },
      // Dùng cho trang /admin-login: chỉ nhận phiên của nhân sự quản trị.
      // Tránh việc login() set user rồi component redirect trước khi kịp kiểm tra role.
      // Dùng API login chung nhưng chỉ giữ phiên ở UI khi role là Admin/Moderator.
      async adminLogin(email, password) {
        const data = await apiRequest(
          "/api/v1/auth/login",
          { method: "POST", body: JSON.stringify({ email, password }) },
          false,
        );
        if (data.mfaRequired) return { mfaRequired: true };
        if (!["admin", "moderator"].includes(data.user?.role)) {
          // Phiên không đủ quyền: thu hồi refresh cookie ngay để không để lại phiên admin sai
          try {
            setAccessToken(data.accessToken);
            await apiRequest("/api/v1/auth/logout", { method: "POST" }, false);
          } catch {
            // bỏ qua — cookie sẽ tự hết hạn
          } finally {
            setAccessToken(null);
          }
          return { forbidden: true };
        }
        setAccessToken(data.accessToken);
        setUser(data.user);
        return { user: data.user };
      },
      // Thu hồi tất cả phiên, sau đó xóa state local.
      async logoutAll() {
        try {
          await apiRequest("/api/v1/auth/logout-all", { method: "POST" }, false);
        } finally {
          setAccessToken(null);
          setUser(null);
        }
      },
      // Đọc danh sách phiên của chính user do backend xác định.
      async getSessions() {
        const result = await apiRequest("/api/v1/auth/sessions");
        return result.sessions;
      },
      // Thu hồi phiên theo ID; nếu là phiên hiện tại thì xóa state.
      async revokeSession(sessionId, current = false) {
        await apiRequest(`/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`, {
          method: "DELETE",
        }, !current);
        if (current) {
          setAccessToken(null);
          setUser(null);
        }
      },
      // Giữ phiên hiện tại, thu hồi các thiết bị/phiên khác.
      async logoutOtherSessions() {
        await apiRequest("/api/v1/auth/logout-others", { method: "POST" });
      },
      // Backend thu hồi mọi phiên sau đổi mật khẩu; UI xóa token/user để login lại.
      async changePassword(currentPassword, newPassword) {
        const result = await apiRequest("/api/v1/auth/change-password", {
          method: "POST",
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        setAccessToken(null);
        setUser(null);
        return result;
      },
      clearAuthState() {
        setAccessToken(null);
        setUser(null);
      },
      apiRequest,
    }),
    [loading, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
