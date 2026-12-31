export function Spinner() {
  return <span className="spinner" aria-hidden="true" />;
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="banner banner-error" role="alert">
      {message}
    </div>
  );
}

export function InfoBanner({ message }: { message: string }) {
  return (
    <div className="banner banner-info" role="status">
      {message}
    </div>
  );
}
