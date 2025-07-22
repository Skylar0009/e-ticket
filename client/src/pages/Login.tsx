import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocation } from 'wouter';
import PageContainer, { MainContent } from '@/components/ui/PageContainer';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAuth } from '@/components/AuthContext';
import { apiRequest } from '@/lib/queryClient';

const cnicSchema = z.object({
  cnic: z.string()
    .min(13, 'CNIC must be exactly 13 digits')
    .max(13, 'CNIC must be exactly 13 digits')
    .regex(/^\d{13}$/, 'CNIC must contain only digits'),
});

const loginSchema = z.object({
  cnic: z.string()
    .min(13, 'CNIC must be exactly 13 digits')
    .max(13, 'CNIC must be exactly 13 digits')
    .regex(/^\d{13}$/, 'CNIC must contain only digits'),
  password: z.string()
    .min(1, 'Password is required')
    .max(50, 'Password cannot exceed 50 characters'),
});

const registerSchema = z.object({
  cnic: z.string()
    .min(13, 'CNIC must be exactly 13 digits')
    .max(13, 'CNIC must be exactly 13 digits')
    .regex(/^\d{13}$/, 'CNIC must contain only digits'),
  fullName: z.string()
    .min(2, 'Full name must be at least 2 characters')
    .max(50, 'Full name cannot exceed 50 characters')
    .regex(/^[a-zA-Z\s]+$/, 'Full name can only contain letters and spaces'),
  phoneNumber: z.string()
    .min(10, 'Phone number must be at least 10 digits')
    .max(15, 'Phone number cannot exceed 15 digits')
    .regex(/^\d{10,15}$/, 'Phone number must contain only digits'),
  password: z.string()
    .min(6, 'Password must be at least 6 characters')
    .max(50, 'Password cannot exceed 50 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, 'Password must contain at least one uppercase letter, one lowercase letter, and one number'),
  confirmPassword: z.string()
    .min(1, 'Please confirm your password'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type CnicForm = z.infer<typeof cnicSchema>;
type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

const Login: React.FC = () => {
  const { login, isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const [step, setStep] = useState<'cnic' | 'login' | 'register'>('cnic');
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentCnic, setCurrentCnic] = useState('');

  // Redirect if already authenticated - always to chat page (vehicle selection interface)
  useEffect(() => {
    if (isAuthenticated) {
      console.log('User is authenticated, redirecting to chat page');
      // Clear any existing vehicle selection to force user to choose again
      localStorage.removeItem('selectedVehicle');
      localStorage.removeItem('returnToChatAfterNavigation');
      setLocation('/chat');
    }
  }, [isAuthenticated, setLocation]);

  const cnicForm = useForm<CnicForm>({
    resolver: zodResolver(cnicSchema),
    defaultValues: { cnic: '' },
  });

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { cnic: '', password: '' },
  });

  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { cnic: '', fullName: '', phoneNumber: '', password: '', confirmPassword: '' },
  });

  const handleCnicSubmit = async (data: CnicForm) => {
    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await apiRequest('/api/auth/check-cnic', 'POST', {
        cnic: data.cnic,
      });

      if (response.ok) {
        const result = await response.json();
        setCurrentCnic(data.cnic);
        
        if (result.exists) {
          setSuccess('CNIC found! Please enter your password.');
          loginForm.setValue('cnic', data.cnic);
          setTimeout(() => setStep('login'), 500);
        } else {
          setSuccess('New user detected! Please complete registration.');
          registerForm.setValue('cnic', data.cnic);
          setTimeout(() => setStep('register'), 500);
        }
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Invalid CNIC format');
      }
    } catch (error) {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (data: LoginForm) => {
    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await apiRequest('/api/auth/login', 'POST', {
        cnic: data.cnic,
        password: data.password,
      });

      if (response.ok) {
        const result = await response.json();
        setSuccess('Login successful! Redirecting...');
        setTimeout(() => {
          console.log('Login successful, clearing localStorage and calling login function');
          // Clear vehicle selection and navigation flags for returning users
          localStorage.removeItem('selectedVehicle');
          localStorage.removeItem('returnToChatAfterNavigation');
          login(result.token, result.user);
          // Force navigation to chat page (vehicle selection interface)
          setTimeout(() => {
            console.log('Forcing navigation to /chat');
            setLocation('/chat');
          }, 100);
        }, 500);
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Invalid credentials');
      }
    } catch (error) {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (data: RegisterForm) => {
    setIsLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await apiRequest('/api/auth/register', 'POST', {
        cnic: data.cnic,
        fullName: data.fullName,
        phoneNumber: data.phoneNumber,
        password: data.password,
        confirmPassword: data.confirmPassword,
      });

      if (response.ok) {
        const result = await response.json();
        setSuccess('Registration successful! Redirecting...');
        setTimeout(() => {
          // For new registrations, also redirect to chat (vehicle selection interface)
          localStorage.removeItem('selectedVehicle');
          localStorage.removeItem('returnToChatAfterNavigation');
          login(result.token, result.user);
          // Force navigation to chat page
          setTimeout(() => {
            console.log('Registration successful, forcing navigation to /chat');
            setLocation('/chat');
          }, 100);
        }, 500);
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Registration failed');
      }
    } catch (error) {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    setStep('cnic');
    setError('');
    setSuccess('');
    setCurrentCnic('');
    cnicForm.reset();
    loginForm.reset();
    registerForm.reset();
  };

  return (
    <PageContainer>
      <MainContent className="flex items-center justify-center min-h-screen bg-gradient-to-br from-green-50 to-slate-50 dark:from-slate-900 dark:to-slate-800">
        <div className="w-full max-w-md mx-4 space-y-8">
          {/* Logo/Brand Section */}
          <div className="text-center space-y-4">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-green-600 rounded-full shadow-lg">
              <svg className="w-10 h-10 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 2C5.58 2 2 5.58 2 10s3.58 8 8 8 8-3.58 8-8-3.58-8-8-8zm3.707 6.293a1 1 0 00-1.414-1.414L9 10.172 7.707 8.88a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            </div>
            <div>
              <h1 className="text-3xl font-bold text-slate-800 dark:text-slate-200">
                E-Challan Assistant
              </h1>
              <p className="text-slate-600 dark:text-slate-400 mt-2 text-lg">
                Punjab Traffic Management System
              </p>
            </div>
          </div>

          <Card className="shadow-xl border-0 bg-white backdrop-blur-sm dark:bg-slate-800">
            <CardHeader className="text-center space-y-2 pb-4">
              <CardTitle className="text-xl font-semibold text-slate-800 dark:text-slate-200">
                {step === 'cnic' && 'Get Started'}
                {step === 'login' && 'Welcome Back'}
                {step === 'register' && 'Create Account'}
              </CardTitle>
              <p className="text-slate-600 dark:text-slate-400 text-sm">
                {step === 'cnic' && 'Enter your CNIC number to continue'}
                {step === 'login' && 'Please enter your credentials'}
                {step === 'register' && 'Fill in your details to register'}
              </p>
            </CardHeader>
          <CardContent className="space-y-6">
            {error && (
              <Alert className="border-red-200 bg-red-50 text-red-800 dark:bg-red-900 dark:text-red-200 dark:border-red-700">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            
            {success && (
              <Alert className="border-green-200 bg-green-50 text-green-800 dark:bg-green-900 dark:text-green-200 dark:border-green-700">
                <AlertDescription>{success}</AlertDescription>
              </Alert>
            )}

          {step === 'cnic' && (
            <form onSubmit={cnicForm.handleSubmit(handleCnicSubmit)} className="space-y-6">
              <div className="space-y-2">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Enter your 13-digit CNIC number to get started
                </p>
                <Input
                  label="CNIC Number"
                  id="cnic"
                  type="text"
                  placeholder="3520084929282"
                  maxLength={13}
                  {...cnicForm.register('cnic')}
                  onInput={(e) => {
                    // Only allow numeric input
                    e.currentTarget.value = e.currentTarget.value.replace(/[^0-9]/g, '');
                  }}
                  error={cnicForm.formState.errors.cnic?.message}
                />
              </div>
              <Button type="submit" className="w-full text-[#ffffff] bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 shadow-lg" isLoading={isLoading}>
                {isLoading ? 'Checking...' : 'Continue'}
              </Button>
            </form>
          )}

          {step === 'login' && (
            <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-5">
              <div className="space-y-2">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Enter your password to access your account
                </p>
              </div>
              <div>
                <Label htmlFor="cnic-display">CNIC Number</Label>
                <Input
                  id="cnic-display"
                  type="text"
                  value={currentCnic}
                  disabled
                  className="bg-gray-100 dark:bg-gray-800"
                />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  {...loginForm.register('password')}
                />
                {loginForm.formState.errors.password && (
                  <p className="text-red-500 text-sm mt-1">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>
              <div className="flex space-x-3 pt-2">
                <Button type="button" variant="outline" onClick={handleBack} className="flex-1">
                  Back
                </Button>
                <Button type="submit" className="flex-1 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 shadow-lg" disabled={isLoading}>
                  {isLoading ? 'Logging in...' : 'Login'}
                </Button>
              </div>
            </form>
          )}

          {step === 'register' && (
            <form onSubmit={registerForm.handleSubmit(handleRegister)} className="space-y-4">
              <div>
                <Label htmlFor="cnic-register">CNIC Number</Label>
                <Input
                  id="cnic-register"
                  type="text"
                  value={currentCnic}
                  disabled
                  className="bg-gray-100 dark:bg-gray-800"
                />
              </div>
              <div>
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  type="text"
                  placeholder="Enter your full name"
                  maxLength={50}
                  {...registerForm.register('fullName')}
                  onInput={(e) => {
                    // Only allow letters and spaces
                    e.currentTarget.value = e.currentTarget.value.replace(/[^a-zA-Z\s]/g, '');
                  }}
                />
                {registerForm.formState.errors.fullName && (
                  <p className="text-red-500 text-sm mt-1">
                    {registerForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="phoneNumber">Phone Number</Label>
                <Input
                  id="phoneNumber"
                  type="tel"
                  placeholder="03001234567"
                  maxLength={15}
                  {...registerForm.register('phoneNumber')}
                  onInput={(e) => {
                    // Only allow numeric input
                    e.currentTarget.value = e.currentTarget.value.replace(/[^0-9]/g, '');
                  }}
                />
                {registerForm.formState.errors.phoneNumber && (
                  <p className="text-red-500 text-sm mt-1">
                    {registerForm.formState.errors.phoneNumber.message}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="password-register">Password</Label>
                <Input
                  id="password-register"
                  type="password"
                  placeholder="Create a password"
                  {...registerForm.register('password')}
                />
                {registerForm.formState.errors.password && (
                  <p className="text-red-500 text-sm mt-1">
                    {registerForm.formState.errors.password.message}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="confirmPassword">Confirm Password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="Confirm your password"
                  {...registerForm.register('confirmPassword')}
                />
                {registerForm.formState.errors.confirmPassword && (
                  <p className="text-red-500 text-sm mt-1">
                    {registerForm.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>
              <div className="flex space-x-2">
                <Button type="button" variant="outline" onClick={handleBack} className="flex-1">
                  Back
                </Button>
                <Button type="submit" className="flex-1 bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 shadow-lg" disabled={isLoading}>
                  {isLoading ? 'Creating Account...' : 'Register'}
                </Button>
              </div>
            </form>
          )}
          </CardContent>
          </Card>
        </div>
      </MainContent>
    </PageContainer>
  );
};

export default Login;