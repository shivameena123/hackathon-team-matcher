import Navbar from "./components/Navbar";
import HeroSection from "./components/HeroSection";
import HowItWorks from "./components/HowItWorks";
import FeaturesSection from "./components/FeaturesSection";
import Footer from "./components/Footer";

function App() {
  return (
    <>
      <Navbar />

      <main>
        <HeroSection />
        <HowItWorks />
        <FeaturesSection />
      </main>

      <Footer />
    </>
  );
}

export default App;