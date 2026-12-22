export default function Notice({ type = "error", children }) {
  if (!children) return null;
  return <div role={type === "error" ? "alert" : "status"} className={`notice notice-${type}`}>{children}</div>;
}
