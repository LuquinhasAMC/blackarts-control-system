import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"

import { ConnectGate, Layout } from "@/components/layout"
import { Toaster } from "@/components/ui/sonner"
import { WorkspaceProvider } from "@/lib/workspace"
import ConnectPage from "@/pages/connect"
import ItemDetailPage from "@/pages/item-detail"
import ItemsPage from "@/pages/items"
import RowDetailPage from "@/pages/row-detail"
import RowsPage from "@/pages/rows"
import SettingsPage from "@/pages/settings"
import TrashPage from "@/pages/trash"
import "@/styles/globals.css"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <WorkspaceProvider>
        <Routes>
          <Route element={<ConnectGate />}>
            <Route element={<Layout />}>
              <Route index element={<Navigate to="/catalogo/audio" replace />} />
              <Route path="/catalogo/:type" element={<ItemsPage />} />
              <Route path="/catalogo/:type/:id" element={<ItemDetailPage />} />
              <Route path="/fileiras" element={<RowsPage />} />
              <Route path="/fileiras/:id" element={<RowDetailPage />} />
              <Route path="/configuracoes" element={<SettingsPage />} />
              <Route path="/lixeira" element={<TrashPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
          <Route path="/conectar" element={<ConnectPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster />
      </WorkspaceProvider>
    </BrowserRouter>
  </StrictMode>
)
