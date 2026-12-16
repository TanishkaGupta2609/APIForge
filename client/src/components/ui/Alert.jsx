
export function Alert({
  children,
  variant = 'info',
  title = null,
  onClose = null,
  className = '',
  ...props
}) {
  const variantStyles = {
    info: 'bg-neutral-950/40 border-neutral-800/60 text-neutral-200',
    success: 'bg-green-950/30 border-green-800/50 text-green-100',
    warning: 'bg-neutral-950/40 border-neutral-800/60 text-neutral-200',
    danger: 'bg-neutral-950/40 border-neutral-800/60 text-neutral-200',
  };

  const iconMap = {
    info: 'ℹ',
    success: '✓',
    warning: '⚠',
    danger: '✕',
  };

  return (
    <div
      role="alert"
      className={`rounded-xl border p-4 flex items-start gap-3 text-sm ${
        variantStyles[variant] || variantStyles.info
      } ${className}`}
      {...props}
    >
      <div className="font-bold text-base leading-none select-none">
        {iconMap[variant] || iconMap.info}
      </div>
      <div className="flex-1">
        {title && <h4 className="font-semibold text-sm mb-1">{title}</h4>}
        <div className="text-xs leading-relaxed opacity-90">{children}</div>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="text-xs opacity-60 hover:opacity-100 transition p-1"
          aria-label="Dismiss alert"
        >
          ✕
        </button>
      )}
    </div>
  );
}

export default Alert;
