import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAuth } from '@/components/AuthContext';
import { apiRequest } from '@/lib/queryClient';

const cnicSchema = z.object({
  cnic: z.string().min(13, 'CNIC must be 13 digits').max(13, 'CNIC must be 13 digits'),
});

const loginSchema = z.object({
  cnic: z.string().min(13, 'CNIC must be 13 digits').max(13, 'CNIC must be 13 digits'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  cnic: z.string().min(13, 'CNIC must be 13 digits').max(13, 'CNIC must be 13 digits'),
  fullName: z.string().min(1, 'Full name is required'),
  phoneNumber: z.string().min(10, 'Phone number must be at least 10 digits'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  confirmPassword: z.string().min(6, 'Confirm password is required'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type CnicForm = z.infer<typeof cnicSchema>;
type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

const Login: React.FC = () => {
  const { login } = useAuth();
  const [step, setStep] = useState<'cnic' | 'login' | 'register'>('cnic');
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentCnic, setCurrentCnic] = useState('');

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

    try {
      const response = await apiRequest('/api/auth/check-cnic', 'POST', {
        cnic: data.cnic,
      });

      if (response.ok) {
        const result = await response.json();
        setCurrentCnic(data.cnic);
        
        if (result.exists) {
          loginForm.setValue('cnic', data.cnic);
          setStep('login');
        } else {
          registerForm.setValue('cnic', data.cnic);
          setStep('register');
        }
      } else {
        setError('Invalid CNIC format');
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

    try {
      const response = await apiRequest('/api/auth/login', 'POST', {
        cnic: data.cnic,
        password: data.password,
      });

      if (response.ok) {
        const result = await response.json();
        login(result.token, result.user);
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
        login(result.token, result.user);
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
    setCurrentCnic('');
    cnicForm.reset();
    loginForm.reset();
    registerForm.reset();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl text-center">
            E-Challan Assistant
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert className="border-red-200 bg-red-50 text-red-800">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {step === 'cnic' && (
            <form onSubmit={cnicForm.handleSubmit(handleCnicSubmit)} className="space-y-4">
              <div>
                <Label htmlFor="cnic">CNIC Number</Label>
                <Input
                  id="cnic"
                  type="text"
                  placeholder="3520084929282"
                  maxLength={13}
                  {...cnicForm.register('cnic')}
                />
                {cnicForm.formState.errors.cnic && (
                  <p className="text-red-500 text-sm mt-1">
                    {cnicForm.formState.errors.cnic.message}
                  </p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? 'Checking...' : 'Continue'}
              </Button>
            </form>
          )}

          {step === 'login' && (
            <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-4">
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
              <div className="flex space-x-2">
                <Button type="button" variant="outline" onClick={handleBack} className="flex-1">
                  Back
                </Button>
                <Button type="submit" className="flex-1" disabled={isLoading}>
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
                  {...registerForm.register('fullName')}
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
                  {...registerForm.register('phoneNumber')}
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
                <Button type="submit" className="flex-1" disabled={isLoading}>
                  {isLoading ? 'Creating Account...' : 'Register'}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;