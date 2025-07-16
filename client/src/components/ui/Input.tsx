import React from 'react';
import { cn } from '@/lib/utils';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  success?: string;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({
  label,
  error,
  success,
  className,
  id,
  ...props
}, ref) => {
  const inputId = id || `input-${Math.random().toString(36).substr(2, 9)}`;

  return (
    <div className="form-group">
      {label && (
        <label htmlFor={inputId} className="form-label">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        className={cn(
          'input-field',
          error && 'border-red-500 focus:border-red-500 focus:ring-red-200',
          success && 'border-green-500 focus:border-green-500 focus:ring-green-200',
          className
        )}
        {...props}
      />
      {error && (
        <p className="error-text">{error}</p>
      )}
      {success && (
        <p className="success-text">{success}</p>
      )}
    </div>
  );
});

Input.displayName = 'Input';

export default Input;