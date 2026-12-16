import { Link } from 'react-router-dom';

/**
 * Reusable design-system Button component.
 * Supports rendering as a React Router <Link> when `to` prop is provided.
 */
export function Button({
  children,
  to = null,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  leftIcon = null,
  rightIcon = null,
  className = '',
  type = 'button',
  ...props
}) {
  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-neutral-950 disabled:opacity-50 disabled:cursor-not-allowed select-none cursor-pointer';

  const variantStyles = {
    primary:
      'bg-green-600 text-white hover:bg-green-500 active:bg-green-700 focus:ring-green-500 shadow-sm shadow-neutral-950',
    secondary:
      'bg-neutral-800 text-neutral-100 hover:bg-neutral-700 active:bg-neutral-850 focus:ring-neutral-500 border border-neutral-700',
    outline:
      'bg-transparent text-neutral-200 border border-neutral-700 hover:bg-neutral-800/60 focus:ring-neutral-500',
    danger:
      'bg-green-600 text-white hover:bg-green-500 active:bg-green-700 focus:ring-green-500 shadow-sm shadow-neutral-950',
    ghost:
      'bg-transparent text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800/40 focus:ring-neutral-500',
    success:
      'bg-green-600 text-white hover:bg-green-500 active:bg-green-700 focus:ring-green-500 shadow-sm shadow-neutral-950',
  };

  const sizeStyles = {
    sm: 'text-xs px-2.5 py-1.5 gap-1.5',
    md: 'text-sm px-4 py-2 gap-2',
    lg: 'text-base px-5 py-2.5 gap-2.5',
  };

  const combinedClasses = `${baseStyles} ${variantStyles[variant] || variantStyles.primary} ${
    sizeStyles[size] || sizeStyles.md
  } ${className}`;

  if (to) {
    return (
      <Link to={to} className={combinedClasses} {...props}>
        {leftIcon}
        <span>{children}</span>
        {rightIcon}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={combinedClasses}
      {...props}
    >
      {isLoading ? (
        <svg
          className="animate-spin -ml-0.5 h-4 w-4 text-current"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8H4z"
          />
        </svg>
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!isLoading && rightIcon}
    </button>
  );
}

export default Button;
