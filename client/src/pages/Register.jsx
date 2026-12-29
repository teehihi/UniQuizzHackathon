import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import AuthLayout, { AuthField, AuthSubmit } from "../components/AuthLayout";
import { API_ENDPOINTS } from "../config/api.js";

export default function Register() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  // Password strength calculator
  const getPasswordStrength = (pwd) => {
    if (!pwd) return { strength: 'none', label: '', color: '' };
    if (pwd.length < 6) return { strength: 'weak', label: 'Yếu', color: 'bg-red-500' };
    if (pwd.length < 10) return { strength: 'medium', label: 'Trung bình', color: 'bg-yellow-500' };
    return { strength: 'strong', label: 'Mạnh', color: 'bg-green-500' };
  };

  const passwordStrength = getPasswordStrength(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setIsLoading(true);

    // Validate fields
    const errors = {};
    if (!fullName.trim()) errors.fullName = "Vui lòng nhập họ tên";
    if (!email.trim()) errors.email = "Vui lòng nhập email";
    if (!password) errors.password = "Vui lòng nhập mật khẩu";
    if (password.length < 6) errors.password = "Mật khẩu phải có ít nhất 6 ký tự";
    if (password !== confirmPassword) errors.confirmPassword = "Mật khẩu không khớp";

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setIsLoading(false);
      toast.error("Vui lòng kiểm tra lại thông tin!");
      return;
    }

    try {
      // Đăng ký trực tiếp (bỏ qua OTP)
      // TODO: Enable OTP verification when email service is ready
      const res = await fetch(API_ENDPOINTS.REGISTER, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, fullName }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Đăng ký thất bại");
      }

      // Lưu token và user info
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      window.dispatchEvent(new Event("userUpdate"));

      toast.success("Đăng ký thành công!");
      
      setTimeout(() => {
        navigate("/");
      }, 1000);

      /* 
      // === CODE CŨ - GỬI OTP (DISABLED) ===
      // Bước 1: Gửi OTP qua email
      const otpRes = await fetch(`${API_ENDPOINTS.REGISTER.replace('/auth/register', '/email/send-otp')}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, fullName }),
      });

      const otpData = await otpRes.json();

      if (!otpRes.ok) {
        throw new Error(otpData.message || "Không thể gửi mã xác thực");
      }

      // Bước 2: Chuyển đến trang xác thực OTP
      toast.success("Mã xác thực đã được gửi đến email của bạn!");
      
      setTimeout(() => {
        navigate("/verify-email", { 
          state: { 
            email,
            fullName,
            password
          } 
        });
      }, 1000);
      */
    } catch (err) {
      setError(err.message || "Có lỗi xảy ra khi đăng ký");
      toast.error(err.message || "Đăng ký thất bại!");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout variant="register" title="Tạo tài khoản" subtitle="Một không gian học tập của riêng bạn, chỉ vài bước để bắt đầu.">
      <form className="auth-form" onSubmit={handleSubmit}>
        {error && <div className="auth-notice error" role="alert">{error}</div>}
        <AuthField id="fullName" label="Họ và tên" value={fullName} onChange={(e)=>setFullName(e.target.value)} placeholder="Nhập họ và tên của bạn" autoComplete="name" error={fieldErrors.fullName} />
        <AuthField id="email" label="Email" type="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" error={fieldErrors.email} required />
        <AuthField id="password" label="Mật khẩu" value={password} onChange={(e)=>setPassword(e.target.value)} placeholder="Ít nhất 6 ký tự" autoComplete="new-password" error={fieldErrors.password} visible={showPassword} onToggle={()=>setShowPassword(!showPassword)} required>
          {password && <div className="auth-strength" data-strength={passwordStrength.strength}><div className="auth-strength-bars" aria-hidden="true"><i/><i/><i/></div><p>Độ mạnh: <strong>{passwordStrength.label}</strong></p></div>}
        </AuthField>
        <AuthField id="confirmPassword" label="Xác nhận mật khẩu" value={confirmPassword} onChange={(e)=>setConfirmPassword(e.target.value)} placeholder="Nhập lại mật khẩu" autoComplete="new-password" error={fieldErrors.confirmPassword} visible={showConfirmPassword} onToggle={()=>setShowConfirmPassword(!showConfirmPassword)} required />
        <AuthSubmit isLoading={isLoading} label="Đăng ký" loadingLabel="Đang xử lý..." />
      </form>
      <p className="auth-switch">Đã có tài khoản? <Link to="/login">Đăng nhập ngay</Link></p>
    </AuthLayout>
  );
}
