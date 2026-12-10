import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./api/cache";
import {
  NavigationToggle,
  Navigation,
  NavigationProvider,
  Loading,
  Empty,
  Page,
} from "./shared/ui";
import { Protected } from "./auth/Protected";
import { PreferencesSync } from "./settings/preferences";
import { MotionSystem, RouteScene } from "./shared/animation";
import { loadWorkPage, preparedWorkPage } from "./shared/cover-transition";
import { VisitTracker } from "./site/visits";
import { pageTitle } from "./site/identity";
import { HomeAccountAction } from "./auth/HomeAccountAction";
import { SiteFiling } from "./site/SiteFiling";
function NavigationChrome() {
  return (
    <>
      <SkipLink />
      <NavigationToggle />
      <Navigation />
      <HomeAccountAction />
    </>
  );
}
const Wall = lazy(() => import("./wall/Wall"));
const AuthPage = lazy(() => import("./auth/AuthPages"));
const Detail = lazy(loadWorkPage);
function WorkRoute() {
  const Component = preparedWorkPage() || Detail;
  return <Component />;
}
const Lists = lazy(() => import("./profile/Lists"));
const Publish = lazy(() => import("./publishing/Publish"));
const EditContent = lazy(() => import("./publishing/EditContent"));
const Settings = lazy(() => import("./settings/Settings"));
const About = lazy(() => import("./site/About"));
const Games = lazy(() => import("./games/Games"));
const Snake = lazy(() => import("./games/snake/Snake"));
const Tetris = lazy(() => import("./games/tetris/Tetris"));
const GomokuLobby = lazy(() => import("./games/GomokuLobby"));
const GomokuRoom = lazy(() => import("./games/GomokuRoom"));
const Search = lazy(() => import("./search/Search"));
const Reports = lazy(() => import("./reports/Reports"));
const Notifications = lazy(() => import("./notifications/Notifications"));
const ReportDetail = lazy(() => import("./reports/ReportDetail"));
const AdminReports = lazy(() => import("./admin/AdminReports"));
const AdminLayout = lazy(() => import("./admin/AdminLayout"));
const AdminUsers = lazy(() => import("./admin/AdminUsers"));
const AdminWorks = lazy(() => import("./admin/AdminWorks"));
const AdminComments = lazy(() => import("./admin/AdminComments"));
const AdminAudit = lazy(() => import("./admin/AdminAudit"));
const AdminHome = lazy(() =>
  import("./admin/AdminLayout").then((m) => ({ default: m.AdminHome })),
);
function Scroll() {
  const location = useLocation();
  useEffect(() => {
    if (
      location.pathname !== "/" &&
      typeof location.state?.restoreScrollY !== "number"
    )
      window.scrollTo(0, 0);
    document.title = pageTitle(location.pathname);
  }, [location.pathname]);
  return null;
}
function SkipLink() {
  if (useLocation().pathname === "/") return null;
  return (
    <a className="skip-link" href="#content">
      跳到内容
    </a>
  );
}
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <NavigationProvider>
          <MotionSystem>
            <Scroll />
            <VisitTracker />
            <PreferencesSync />
            <NavigationChrome />
            <div id="content">
              <RouteScene>
                <Suspense fallback={<Loading />}>
                  <Routes>
                    <Route path="/" element={<Wall />} />
                    <Route
                      path="/welcome"
                      element={<Navigate to="/" replace />}
                    />
                    <Route path="/works/:workId" element={<WorkRoute />} />
                    <Route path="/users/:userId" element={<Lists />} />
                    <Route
                      path="/me/works"
                      element={
                        <Protected>
                          <Lists />
                        </Protected>
                      }
                    />
                    <Route
                      path="/me/bookmarks"
                      element={
                        <Protected>
                          <Lists />
                        </Protected>
                      }
                    />
                    <Route
                      path="/publish"
                      element={
                        <Protected>
                          <Publish />
                        </Protected>
                      }
                    />
                    <Route
                      path="/publish/:workId"
                      element={
                        <Protected>
                          <Publish />
                        </Protected>
                      }
                    />
                    <Route
                      path="/works/:workId/edit"
                      element={
                        <Protected>
                          <EditContent />
                        </Protected>
                      }
                    />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/games" element={<Games />} />
                    <Route path="/games/snake" element={<Snake />} />
                    <Route path="/games/tetris" element={<Tetris />} />
                    <Route
                      path="/games/gomoku"
                      element={
                        <Protected>
                          <GomokuLobby />
                        </Protected>
                      }
                    />
                    <Route
                      path="/games/gomoku/:roomId"
                      element={
                        <Protected>
                          <GomokuRoom />
                        </Protected>
                      }
                    />
                    <Route path="/search" element={<Search />} />
                    <Route
                      path="/notifications"
                      element={
                        <Protected>
                          <Notifications />
                        </Protected>
                      }
                    />
                    <Route
                      path="/me/reports"
                      element={
                        <Protected>
                          <Reports />
                        </Protected>
                      }
                    />
                    <Route
                      path="/me/reports/:reportId"
                      element={
                        <Protected>
                          <ReportDetail />
                        </Protected>
                      }
                    />
                    <Route
                      path="/admin"
                      element={
                        <Protected>
                          <AdminLayout />
                        </Protected>
                      }
                    >
                      <Route index element={<AdminHome />} />
                      <Route path="users" element={<AdminUsers />} />
                      <Route path="works" element={<AdminWorks />} />
                      <Route path="comments" element={<AdminComments />} />
                      <Route path="reports" element={<AdminReports />} />
                      <Route path="audit-logs" element={<AdminAudit />} />
                    </Route>
                    {[
                      "login",
                      "register",
                      "verify-email",
                      "forgot-password",
                      "reset-password",
                    ].map((path) => (
                      <Route
                        key={path}
                        path={`/${path}`}
                        element={<AuthPage key={path} />}
                      />
                    ))}
                    <Route
                      path="*"
                      element={
                        <Page title="页面不存在">
                          <Empty>请检查页面地址</Empty>
                        </Page>
                      }
                    />
                  </Routes>
                </Suspense>
              </RouteScene>
            </div>
            <SiteFiling />
          </MotionSystem>
        </NavigationProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
