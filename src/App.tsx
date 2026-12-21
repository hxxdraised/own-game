import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { HostPage } from "./components/host/HostPage";
import { ControllerPage } from "./components/controller/ControllerPage";
import { EditorPage } from "./components/editor/EditorPage";

const App: React.FC = () => {
  return (
    <div
      className="relative min-h-screen select-none overflow-hidden bg-cover bg-center"
      style={{ backgroundImage: "url(/content-bg.jpg)" }}
    >
      {/* Декорации — как в «100 к 1» */}
      <div className="pointer-events-none absolute -left-10 bottom-0 z-10 size-1/3">
        <img
          src="/left-bottom-decoration.png"
          alt=""
          className="size-full object-contain"
        />
      </div>
      <div className="pointer-events-none absolute -right-12 top-0 z-10 size-1/5">
        <img
          src="/right-top-decoration.png"
          alt=""
          className="size-full object-contain"
        />
      </div>

      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HostPage />} />
          <Route path="/controller" element={<ControllerPage />} />
          <Route path="/editor" element={<EditorPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
};

export default App;
