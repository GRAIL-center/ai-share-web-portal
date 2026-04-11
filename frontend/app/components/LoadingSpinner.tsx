export default function LoadingSpinner({
  className = "",
  label = "Loading",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div
      className={`inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#e5e7eb] border-t-[#4f46e5] ${className}`}
      role="status"
      aria-label={label}
    />
  );
}
