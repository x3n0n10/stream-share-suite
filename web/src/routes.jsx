import { Navigate, useLocation, useOutletContext, useParams } from "react-router-dom";
import App from "./App.jsx";
import HomePage from "./pages/Home.jsx";
import ActivityPage from "./pages/Activity.jsx";
import ContentPage from "./pages/Content.jsx";
import Vpn from "./pages/Vpn.jsx";
import Aliases from "./pages/Aliases.jsx";
import Settings from "./pages/Settings.jsx";
import Stack from "./pages/Stack.jsx";
import Setup from "./pages/Setup.jsx";
import { REDIRECTS, redirectTarget } from "./lib/nav.js";

function Redirect() {
  const { pathname, search } = useLocation();
  return <Navigate replace to={redirectTarget(pathname, search)} />;
}

// Temporary: new paths render the old pages until the redesigned ones land.
const SECTION_PAGES = { stack: Stack, vpn: Vpn, aliases: Aliases };
function SettingsSection() {
  const { section } = useParams();
  const { pollIntervalMs, onConfigChanged } = useOutletContext();
  const Page = SECTION_PAGES[section];
  return Page ? <Page pollIntervalMs={pollIntervalMs} /> : <Settings onConfigChanged={onConfigChanged} />;
}

const withPoll = (Page) => function Wrapped() {
  return <Page pollIntervalMs={useOutletContext().pollIntervalMs} />;
};
const Home = withPoll(HomePage);
const Activity = withPoll(ActivityPage);
const Content = withPoll(ContentPage);

export const routes = [
  {
    element: <App />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/activity", element: <Activity /> },
      { path: "/content", element: <Content /> },
      {
        path: "/settings",
        children: [
          { index: true, element: <SettingsSection /> },
          { path: ":section", element: <SettingsSection /> },
        ],
      },
      { path: "/setup", element: <Setup /> },
      ...Object.keys(REDIRECTS).map((path) => ({ path, element: <Redirect /> })),
    ],
  },
];
