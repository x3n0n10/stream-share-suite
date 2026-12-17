import { Navigate, useLocation, useOutletContext } from "react-router-dom";
import App from "./App.jsx";
import HomePage from "./pages/Home.jsx";
import ActivityPage from "./pages/Activity.jsx";
import ContentPage from "./pages/Content.jsx";
import SettingsLayout, { SettingsIndex, SettingsSection } from "./pages/settings/SettingsLayout.jsx";
import Setup from "./pages/Setup.jsx";
import { REDIRECTS, redirectTarget } from "./lib/nav.js";

function Redirect() {
  const { pathname, search } = useLocation();
  return <Navigate replace to={redirectTarget(pathname, search)} />;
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
        element: <SettingsLayout />,
        children: [
          { index: true, element: <SettingsIndex /> },
          { path: ":section", element: <SettingsSection /> },
        ],
      },
      { path: "/setup", element: <Setup /> },
      ...Object.keys(REDIRECTS).map((path) => ({ path, element: <Redirect /> })),
    ],
  },
];
