export default function LoadingSpinner({ text = "Loading..." }) {
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center gap-4">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-gray-950" />

      {text && <p className="text-sm text-gray-500">{text}</p>}
    </div>
  );
}