import Shell from "./Shell.jsx";

// Adapter for pages not yet moved to Shell; deleted in Task 11.
export default function Layout({ headerExtra, ...rest }) {
  return <Shell actions={headerExtra} {...rest} />;
}
