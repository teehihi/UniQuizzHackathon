import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import AuthLayout, { AuthField, AuthSubmit } from "../components/AuthLayout";
import API_BASE_URL, { API_ENDPOINTS } from "../config/api.js";

export default function Login() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [isColdStarting, setIsColdStarting] = useState(false);
  const navigate = useNavigate();

  // Tự động gửi ping đánh thức Backend ngay khi vào trang Login
  useEffect(() => {
    fetch(`${API_BASE_URL}/health`).catch(() => {});
  }, []);

  // Nhận thông báo và email từ trang Register
  useEffect(() => {
    if (location.state?.message) {
      setSuccessMessage(location.state.message);
      // Tự động điền email nếu có
      if (location.state.email) {
        setEmail(location.state.email);
      }
      // Xóa state sau khi đã hiển thị
      window.history.replaceState({}, document.title);
    }
  }, [location]);

  // Load remembered email
  useEffect(() => {
    const rememberedEmail = localStorage.getItem('rememberedEmail');
    if (rememberedEmail) {
      setEmail(rememberedEmail);
      setRememberMe(true);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setIsLoading(true);

    // Validate
    const errors = {};
    if (!email.trim()) errors.email = "Vui lòng nhập email";
    if (!password) errors.password = "Vui lòng nhập mật khẩu";

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setIsLoading(false);
      toast.error("Vui lòng kiểm tra lại thông tin!");
      return;
    }

    let coldTimer = setTimeout(() => {
      setIsColdStarting(true);
    }, 3500);

    try {
      const res = await fetch(API_ENDPOINTS.LOGIN, {
        method: "POST",
        signal: AbortSignal.timeout(60000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Đăng nhập thất bại");
      }

      // Lưu token và user info
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      // Remember me
      if (rememberMe) {
        localStorage.setItem('rememberedEmail', email);
      } else {
        localStorage.removeItem('rememberedEmail');
      }

      // Dispatch custom event để Header cập nhật (trong cùng tab)
      window.dispatchEvent(new Event("userUpdate"));

      toast.success(`Chào mừng ${data.user.fullName || data.user.email}!`);

      // Chuyển về trang redirect hoặc trang chủ
      const target = searchParams.get('redirect') || location.state?.from;
      const redirectUrl = typeof target === 'string' && /^\/(?![\/\\])/.test(target) ? target : '/';
      setTimeout(() => {
        navigate(redirectUrl, { replace: true });
      }, 800);
    } catch (err) {
      setError(err.message || "Có lỗi xảy ra khi đăng nhập");
      toast.error(err.message || "Đăng nhập thất bại!");
    } finally {
      clearTimeout(coldTimer);
      setIsColdStarting(false);
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout variant="login" title="Đăng nhập" subtitle="Tiếp tục học tập cùng UniQuizz.">
      <form className="auth-form" onSubmit={handleSubmit}>
        {successMessage && <div className="auth-notice success" role="status">{successMessage}</div>}
        {error && <div className="auth-notice error" role="alert">{error}</div>}
        <AuthField id="email" label="Email" type="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" error={fieldErrors.email} required />
        <AuthField id="password" label="Mật khẩu" value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="Nhập mật khẩu" autoComplete="current-password" error={fieldErrors.password} visible={showPassword} onToggle={()=>setShowPassword(!showPassword)} required />
        <div className="auth-form-options">
          <label><input type="checkbox" checked={rememberMe} onChange={(e)=>setRememberMe(e.target.checked)} /> Ghi nhớ đăng nhập</label>
          <Link to="/forgot-password">Quên mật khẩu?</Link>
        </div>
        <AuthSubmit isLoading={isLoading} label="Đăng nhập" loadingLabel="Đang đăng nhập..." />
        {isColdStarting && <p className="auth-notice warning" role="status">Máy chủ đang khởi động từ trạng thái nghỉ. Quá trình này có thể mất 30–50 giây, vui lòng chờ nhé!</p>}
      </form>
      <p className="auth-switch">Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link></p>
    </AuthLayout>
  );
}
