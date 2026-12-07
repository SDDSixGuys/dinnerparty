import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { TimerProvider } from "./TimerContext";
import { ThemeProvider } from "./ThemeContext";
import { AuthProvider } from "./auth/AuthProvider";
import ThemedToaster from "./components/ThemedToaster";
import { queryClient } from "./lib/queryClient";
import AppRoutes from "./routes/AppRoutes";

export default function App() {
  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeProvider>
            <TimerProvider>
              <AppRoutes />
              <ThemedToaster />
            </TimerProvider>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  );
}
