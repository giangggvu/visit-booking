import { Alert } from "./ui";

/** Shows a `?thong-bao=` message left by a Server Action that redirected back here. */
export function Notice({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Alert tone="success" role="status">
      {message.slice(0, 300)}
    </Alert>
  );
}
