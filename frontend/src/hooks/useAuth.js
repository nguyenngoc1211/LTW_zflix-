// Hook đọc state/thao tác auth từ AuthProvider ở các trang React.
import { useContext } from "react";
import { AuthContext } from "../context/auth-context.js";

// Không có Provider thì báo lỗi rõ ràng thay vì dùng context null.
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
