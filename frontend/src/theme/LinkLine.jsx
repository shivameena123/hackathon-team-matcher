function LinkLine() {
  return <svg className="linkcraft-link-line" viewBox="0 0 1000 36" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 18 H1000" />
    {[125, 375, 625, 875].map((x) => <circle key={x} cx={x} cy="18" r="5" />)}
  </svg>;
}

export default LinkLine;
