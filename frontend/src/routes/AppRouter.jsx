import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import Spinner from '../components/common/Spinner';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { ROLES } from '../utils/constants';
import { loginRedirectState, peekLandingPath } from '../utils/returnPath';

// Layouts — lazy, so the admin shell is never downloaded by students
// (and vice versa), and neither is downloaded on the public pages.
const AdminLayout = lazy(() => import('../components/layout/AdminLayout'));
const StudentLayout = lazy(() => import('../components/layout/StudentLayout'));

// Pages — Public
const Landing = lazy(() => import('../pages/Landing'));
const Login = lazy(() => import('../pages/auth/Login'));
const Register = lazy(() => import('../pages/auth/Register'));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/auth/ResetPassword'));
const NotFound = lazy(() => import('../pages/NotFound'));
const Profile = lazy(() => import('../pages/Profile'));
const Notifications = lazy(() => import('../pages/Notifications'));

// Pages — Admin
const AdminDashboard = lazy(() => import('../pages/admin/Dashboard'));
const QuizList = lazy(() => import('../pages/admin/quizzes/QuizList'));
const CreateQuiz = lazy(() => import('../pages/admin/quizzes/CreateQuiz'));
const EditQuiz = lazy(() => import('../pages/admin/quizzes/EditQuiz'));
const QuizQuestionManager = lazy(() => import('../pages/admin/quizzes/QuizQuestionManager'));
const QuestionBank = lazy(() => import('../pages/admin/questions/QuestionBank'));
const GroupManagement = lazy(() => import('../pages/admin/groups/GroupManagement'));
const StudentList = lazy(() => import('../pages/admin/students/StudentList'));
const StudentDetail = lazy(() => import('../pages/admin/students/StudentDetail'));
const Analytics = lazy(() => import('../pages/admin/analytics/Analytics'));
const Settings = lazy(() => import('../pages/admin/settings/Settings'));
const GradingQueue = lazy(() => import('../pages/admin/grading/GradingQueue'));
const GradingReview = lazy(() => import('../pages/admin/grading/GradingReview'));

// Pages — Student
const StudentDashboard = lazy(() => import('../pages/student/Dashboard'));
const QuizBrowse = lazy(() => import('../pages/student/quizzes/QuizBrowse'));
const QuizDetail = lazy(() => import('../pages/student/quizzes/QuizDetail'));
const PracticeHome = lazy(() => import('../pages/student/practice/PracticeHome'));
const PracticeTake = lazy(() => import('../pages/student/practice/PracticeTake'));
const StudyHome = lazy(() => import('../pages/student/study/StudyHome'));
const StudyDoc = lazy(() => import('../pages/student/study/StudyDoc'));
const StudentQuizLeaderboard = lazy(() => import('../pages/student/leaderboard/QuizLeaderboard'));
const AdminQuizLeaderboard = lazy(() => import('../pages/admin/quizzes/QuizLeaderboard'));
const QuizTaking = lazy(() => import('../pages/student/quiz-taking/QuizTaking'));
const AttemptResult = lazy(() => import('../pages/student/results/AttemptResult'));
const AttemptReview = lazy(() => import('../pages/student/results/AttemptReview'));
const AttemptHistory = lazy(() => import('../pages/student/results/AttemptHistory'));

// ─── Loading Fallback ────────────────────────────────────

function FullscreenSpinner() {
    return (
        <div className="min-h-[60vh] flex items-center justify-center">
            <Spinner />
        </div>
    );
}

// ─── Route Guards ────────────────────────────────────────

function PublicRoute({ children }) {
    const { isAuthenticated, user } = useAuthStore();
    const location = useLocation();
    if (isAuthenticated && user?.role) {
        // Back to the page they were on before the session ended, else the dashboard.
        return <Navigate to={peekLandingPath(user.role, user.email, location.state?.from)} replace />;
    }
    return children;
}

function AdminRoute() {
    const { isAuthenticated, user } = useAuthStore();
    const location = useLocation();
    if (!isAuthenticated) return <Navigate to="/login" replace state={loginRedirectState(location)} />;
    if (user?.role === ROLES.STUDENT) return <Navigate to="/student/dashboard" replace />;
    return (
        <AdminLayout>
            <ErrorBoundary>
                <Suspense fallback={<FullscreenSpinner />}>
                    <Outlet />
                </Suspense>
            </ErrorBoundary>
        </AdminLayout>
    );
}

function StudentRoute() {
    const { isAuthenticated, user } = useAuthStore();
    const location = useLocation();
    if (!isAuthenticated) return <Navigate to="/login" replace state={loginRedirectState(location)} />;
    if (user?.role === ROLES.ADMIN || user?.role === ROLES.SUPER_ADMIN) {
        return <Navigate to="/admin/dashboard" replace />;
    }
    return (
        <StudentLayout>
            <ErrorBoundary>
                <Suspense fallback={<FullscreenSpinner />}>
                    <Outlet />
                </Suspense>
            </ErrorBoundary>
        </StudentLayout>
    );
}

// Auth-only guard — no layout wrapper (full-screen quiz taking)
function QuizRoute() {
    const { isAuthenticated } = useAuthStore();
    const location = useLocation();
    if (!isAuthenticated) return <Navigate to="/login" replace state={loginRedirectState(location)} />;
    return (
        <ErrorBoundary>
            <Outlet />
        </ErrorBoundary>
    );
}

// ─── AppRouter ───────────────────────────────────────────

export default function AppRouter() {
    const { isLoading, initFromStorage } = useAuthStore();

    useEffect(() => {
        initFromStorage();
    }, [initFromStorage]);

    if (isLoading) {
        return (
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '100vh',
            }}>
                <Spinner />
            </div>
        );
    }

    return (
        <ErrorBoundary>
            <Suspense fallback={<FullscreenSpinner />}>
                <Routes>
                    {/* ── Public ── */}
                    <Route path="/" element={<PublicRoute><Landing /></PublicRoute>} />
                    <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
                    <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
                    <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>} />
                    <Route path="/reset-password" element={<PublicRoute><ResetPassword /></PublicRoute>} />

                    {/* ── Admin ── */}
                    <Route element={<AdminRoute />}>
                        <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                        <Route path="/admin/dashboard" element={<AdminDashboard />} />
                        <Route path="/admin/quizzes" element={<QuizList />} />
                        <Route path="/admin/quizzes/create" element={<CreateQuiz />} />
                        <Route path="/admin/quizzes/:quizUuid/edit" element={<EditQuiz />} />
                        <Route path="/admin/quizzes/:quizUuid/questions" element={<QuizQuestionManager />} />
                        <Route path="/admin/quizzes/:quizUuid/leaderboard" element={<AdminQuizLeaderboard />} />
                        <Route path="/admin/questions" element={<QuestionBank />} />
                        <Route path="/admin/groups" element={<GroupManagement />} />
                        <Route path="/admin/students" element={<StudentList />} />
                        <Route path="/admin/students/:userUuid" element={<StudentDetail />} />
                        <Route path="/admin/grading" element={<GradingQueue />} />
                        <Route path="/admin/grading/:attemptUuid" element={<GradingReview />} />
                        <Route path="/admin/attempts/:attemptUuid" element={<GradingReview />} />
                        <Route path="/admin/analytics" element={<Analytics />} />
                        <Route path="/admin/settings" element={<Settings />} />
                        <Route path="/admin/profile" element={<Profile />} />
                        <Route path="/admin/notifications" element={<Notifications />} />
                    </Route>

                    {/* ── Student ── */}
                    <Route element={<StudentRoute />}>
                        <Route path="/student" element={<Navigate to="/student/dashboard" replace />} />
                        <Route path="/student/dashboard" element={<StudentDashboard />} />
                        <Route path="/student/quizzes" element={<QuizBrowse />} />
                        <Route path="/student/quizzes/:quizUuid" element={<QuizDetail />} />
                        <Route path="/student/quizzes/:quizUuid/leaderboard" element={<StudentQuizLeaderboard />} />
                        <Route path="/student/practice" element={<PracticeHome />} />
                        <Route path="/student/practice/study" element={<StudyHome />} />
                        <Route path="/student/practice/study/:uuid" element={<StudyDoc />} />
                        <Route path="/student/practice/:uuid" element={<PracticeTake />} />
                        <Route path="/student/results/:attemptUuid" element={<AttemptResult />} />
                        <Route path="/student/results/:attemptUuid/review" element={<AttemptReview />} />
                        <Route path="/student/history" element={<AttemptHistory />} />
                        <Route path="/student/profile" element={<Profile />} />
                        <Route path="/student/notifications" element={<Notifications />} />
                    </Route>

                    {/* ── Quiz Taking — full screen, no StudentLayout ── */}
                    <Route element={<QuizRoute />}>
                        <Route path="/student/quiz/:attemptUuid" element={<QuizTaking />} />
                    </Route>

                    {/* ── Catch All ── */}
                    <Route path="*" element={<NotFound />} />
                </Routes>
            </Suspense>
        </ErrorBoundary>
    );
}
