"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Ticket,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Shield,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export default function LoginPage() {
  const router = useRouter();
  const { login, setDemoUser } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Validation Errors
  const [errors, setErrors] = useState<{ email?: string; password?: string; general?: string }>({});
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({});

  const validateEmail = (val: string) => {
    if (!val.trim()) return "Email không được để trống";
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(val)) return "Email không đúng định dạng (ví dụ: user@ezticket.vn)";
    return undefined;
  };

  const validatePassword = (val: string) => {
    if (!val) return "Mật khẩu không được để trống";
    if (val.length < 6) return "Mật khẩu tối thiểu 6 ký tự";
    return undefined;
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setEmail(val);
    if (touched.email) {
      setErrors((prev) => ({ ...prev, email: validateEmail(val) }));
    }
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setPassword(val);
    if (touched.password) {
      setErrors((prev) => ({ ...prev, password: validatePassword(val) }));
    }
  };

  const handleBlur = (field: "email" | "password") => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    if (field === "email") {
      setErrors((prev) => ({ ...prev, email: validateEmail(email) }));
    } else {
      setErrors((prev) => ({ ...prev, password: validatePassword(password) }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true });

    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);

    if (emailError || passwordError) {
      setErrors({ email: emailError, password: passwordError });
      toast.error("Vui lòng kiểm tra lại thông tin đăng nhập");
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      const result = await login(email, password);
      if (result.success) {
        toast.success("Đăng nhập thành công!", {
          description: result.message || "Chào mừng bạn quay trở lại với EzTicket",
        });
        // Check if admin to redirect appropriately
        if (email.toLowerCase().includes("admin")) {
          router.push("/admin");
        } else {
          router.push("/");
        }
      } else {
        setErrors({ general: result.message || "Tài khoản hoặc mật khẩu không chính xác" });
        toast.error(result.message || "Đăng nhập thất bại");
      }
    } catch (err: any) {
      setErrors({ general: err?.message || "Đã xảy ra lỗi kết nối" });
      toast.error("Không thể kết nối đến máy chủ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickDemo = (role: "ROLE_ADMIN" | "ROLE_CUSTOMER") => {
    setDemoUser(role);
    toast.success(`Đã kích hoạt phiên đăng nhập ${role === "ROLE_ADMIN" ? "Admin" : "Khách hàng"}!`);
    if (role === "ROLE_ADMIN") {
      router.push("/admin");
    } else {
      router.push("/");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12 relative overflow-hidden">
      {/* Background Glows */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-primary/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-purple-500/15 blur-3xl" />

      <div className="w-full max-w-md space-y-6 relative z-10">
        {/* Brand header */}
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
              <Ticket className="h-6 w-6" />
            </div>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Đăng nhập vào EzTicket
          </h1>
          <p className="text-sm text-muted-foreground">
            Nhập email và mật khẩu để tiếp tục đặt vé và quản lý đơn hàng
          </p>
        </div>

        {/* Login Card */}
        <Card className="border-border shadow-xl backdrop-blur-sm bg-card/90">
          <CardHeader className="space-y-1 pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Xác thực tài khoản</CardTitle>
              <Badge variant="outline" className="text-[11px] border-primary/30 text-primary">
                SCRUM-18
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Kết nối trực tiếp API Backend <code className="text-primary font-mono">/api/v1/auth/login</code>
            </CardDescription>
          </CardHeader>

          <CardContent>
            {/* General Error Banner */}
            {errors.general && (
              <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errors.general}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email Field */}
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold">
                  Địa chỉ Email <span className="text-destructive">*</span>
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="ban@example.com"
                    value={email}
                    onChange={handleEmailChange}
                    onBlur={() => handleBlur("email")}
                    className={`pl-9 ${
                      touched.email && errors.email
                        ? "border-destructive focus-visible:ring-destructive"
                        : touched.email && !errors.email
                        ? "border-emerald-500"
                        : ""
                    }`}
                  />
                  {touched.email && !errors.email && (
                    <CheckCircle2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-500" />
                  )}
                </div>
                {touched.email && errors.email && (
                  <p className="text-[11px] text-destructive flex items-center gap-1 mt-1">
                    <AlertCircle className="h-3 w-3" /> {errors.email}
                  </p>
                )}
              </div>

              {/* Password Field */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-xs font-semibold">
                    Mật khẩu <span className="text-destructive">*</span>
                  </Label>
                  <Link
                    href="/#forgot-password"
                    className="text-xs text-primary hover:underline"
                  >
                    Quên mật khẩu?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Tối thiểu 6 ký tự"
                    value={password}
                    onChange={handlePasswordChange}
                    onBlur={() => handleBlur("password")}
                    className={`pl-9 pr-10 ${
                      touched.password && errors.password
                        ? "border-destructive focus-visible:ring-destructive"
                        : touched.password && !errors.password
                        ? "border-emerald-500"
                        : ""
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {touched.password && errors.password && (
                  <p className="text-[11px] text-destructive flex items-center gap-1 mt-1">
                    <AlertCircle className="h-3 w-3" /> {errors.password}
                  </p>
                )}
              </div>

              {/* Remember Me Checkbox */}
              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="remember"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <Label htmlFor="remember" className="text-xs text-muted-foreground cursor-pointer">
                  Ghi nhớ phiên đăng nhập trên thiết bị này
                </Label>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full gap-2 shadow-md shadow-primary/25 mt-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang xác thực...
                  </>
                ) : (
                  <>
                    Đăng nhập <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          </CardContent>

          {/* Quick Demo Login Helpers */}
          <CardFooter className="flex flex-col border-t border-border pt-4 space-y-3 bg-muted/20">
            <p className="text-[11px] text-muted-foreground text-center">
              Chế độ thử nghiệm nhanh (Quick Demo)
            </p>
            <div className="grid grid-cols-2 gap-2 w-full">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleQuickDemo("ROLE_ADMIN")}
                className="text-xs border-amber-500/40 hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 gap-1.5"
              >
                <Shield className="h-3.5 w-3.5" />
                Vào vai Admin
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleQuickDemo("ROLE_CUSTOMER")}
                className="text-xs gap-1.5"
              >
                <Ticket className="h-3.5 w-3.5 text-primary" />
                Vào vai Khách
              </Button>
            </div>
          </CardFooter>
        </Card>

        {/* Link to Register */}
        <p className="text-center text-sm text-muted-foreground">
          Chưa có tài khoản EzTicket?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            Đăng ký tài khoản mới ngay
          </Link>
        </p>
      </div>
    </div>
  );
}
