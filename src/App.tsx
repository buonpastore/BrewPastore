import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import { Layout } from "./components/Layout";

// ogni pagina si scarica solo quando la si apre: l'app parte più veloce sul telefono
const BeerCosts = lazy(() => import("./pages/BeerCosts").then((m) => ({ default: m.BeerCosts })));
const Utilities = lazy(() => import("./pages/Utilities").then((m) => ({ default: m.Utilities })));
const Tasks = lazy(() => import("./pages/Tasks").then((m) => ({ default: m.Tasks })));
const Recipes = lazy(() => import("./pages/Recipes").then((m) => ({ default: m.Recipes })));
const RecipeDetail = lazy(() => import("./pages/RecipeDetail").then((m) => ({ default: m.RecipeDetail })));
const Batches = lazy(() => import("./pages/Batches").then((m) => ({ default: m.Batches })));
const BatchDetail = lazy(() => import("./pages/BatchDetail").then((m) => ({ default: m.BatchDetail })));
const PurchaseDetail = lazy(() => import("./pages/Purchases").then((m) => ({ default: m.PurchaseDetail })));
const MaterialsHub = lazy(() => import("./pages/MaterialsHub").then((m) => ({ default: m.MaterialsHub })));
const Expenses = lazy(() => import("./pages/Expenses").then((m) => ({ default: m.Expenses })));
const Tastings = lazy(() => import("./pages/Tastings").then((m) => ({ default: m.Tastings })));
const Cellar = lazy(() => import("./pages/Cellar").then((m) => ({ default: m.Cellar })));
const RevenuePage = lazy(() => import("./pages/Sales").then((m) => ({ default: m.RevenuePage })));
const Events = lazy(() => import("./pages/Events").then((m) => ({ default: m.Events })));
const EquipmentProjects = lazy(() => import("./pages/Equipment").then((m) => ({ default: m.EquipmentProjects })));
const EquipmentProject = lazy(() => import("./pages/Equipment").then((m) => ({ default: m.EquipmentProject })));
const EquipmentQuote = lazy(() => import("./pages/Equipment").then((m) => ({ default: m.EquipmentQuote })));
const ChatPage = lazy(() => import("./pages/Misc").then((m) => ({ default: m.ChatPage })));
const Dashboard = lazy(() => import("./pages/Misc").then((m) => ({ default: m.Dashboard })));
const HistoryPage = lazy(() => import("./pages/Misc").then((m) => ({ default: m.HistoryPage })));
const Login = lazy(() => import("./pages/Misc").then((m) => ({ default: m.Login })));
const Settings = lazy(() => import("./pages/Misc").then((m) => ({ default: m.Settings })));

export default function App() {
  const { session, loading } = useAuth();
  if (loading) return <div className="center-screen">🍺 Caricamento…</div>;
  if (!session) return <Suspense fallback={<div className="center-screen">🍺 Caricamento…</div>}><Login /></Suspense>;
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="ricette" element={<Recipes />} />
          <Route path="ricette/:id" element={<RecipeDetail />} />
          <Route path="batch" element={<Batches />} />
          <Route path="batch/:id" element={<BatchDetail />} />
          <Route path="degustazioni" element={<Tastings />} />
          <Route path="cantina" element={<Cellar />} />
          <Route path="ricavi" element={<RevenuePage />} />
          <Route path="acquisti" element={<Navigate to="/materie-prime?vista=acquisti" replace />} />
          <Route path="acquisti/:id" element={<PurchaseDetail />} />
          <Route path="materie-prime" element={<MaterialsHub />} />
          <Route path="spese" element={<Expenses />} />
          <Route path="costi" element={<BeerCosts />} />
          <Route path="impianto" element={<EquipmentProjects />} />
          <Route path="impianto/:id" element={<EquipmentProject />} />
          <Route path="impianto/preventivo/:id" element={<EquipmentQuote />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="task" element={<Tasks />} />
          <Route path="eventi" element={<Events />} />
          <Route path="storico" element={<HistoryPage />} />
          <Route path="impostazioni" element={<Settings />} />
          <Route path="utilita" element={<Navigate to="/utilita/carbonazione" replace />} />
          <Route path="utilita/:tool" element={<Utilities />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
