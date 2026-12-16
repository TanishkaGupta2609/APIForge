
/**
 * Reusable design-system Badge component with status presets.
 */
export function Badge({
  children,
  variant = 'neutral',
  status = null,
  size = 'md',
  dot = false,
  className = '',
  ...props
}) {
  const statusMap = {
    queued: { variant: 'warning', label: 'Queued' },
    running: { variant: 'info', label: 'Running' },
    completed: { variant: 'success', label: 'Completed' },
    failed: { variant: 'danger', label: 'Failed' },
    cancelled: { variant: 'neutral', label: 'Cancelled' },
    online: { variant: 'success', label: 'Online' },
    offline: { variant: 'danger', label: 'Offline' },
  };

  const activeVariant = status && statusMap[status] ? statusMap[status].variant : variant;
  const content = children || (status && statusMap[status]?.label) || status;

  const variantStyles = {
    success: 'bg-green-950/50 text-green-300 border-green-800/70',
    warning: 'bg-neutral-950/70 text-neutral-300 border-neutral-800/80',
    danger: 'bg-neutral-950/70 text-neutral-300 border-neutral-800/80',
    info: 'bg-neutral-950/70 text-neutral-300 border-neutral-800/80',
    neutral: 'bg-neutral-800/70 text-neutral-300 border-neutral-700/80',
  };

  const dotColor = {
    success: 'bg-green-400',
    warning: 'bg-neutral-400',
    danger: 'bg-neutral-400',
    info: 'bg-neutral-400',
    neutral: 'bg-neutral-400',
  };

  const sizeStyles = {
    sm: 'text-[10px] px-2 py-0.5',
    md: 'text-xs px-2.5 py-0.5',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border ${
        variantStyles[activeVariant] || variantStyles.neutral
      } ${sizeStyles[size] || sizeStyles.md} ${className}`}
      {...props}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${dotColor[activeVariant] || dotColor.neutral}`}
        />
      )}
      {content}
    </span>
  );
}

export default Badge;
