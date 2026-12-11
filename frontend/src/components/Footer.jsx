import { useAuth } from "../auth/useAuth";
import { EffectsSwitch, ThemeSwitch } from "../effects/EffectsProvider";

function Footer() {
  const { user } = useAuth();
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-project">
          <strong>Hackathon Team Matcher</strong>
          <span>Minor Project, CSE VII Semester, MBM University Jodhpur</span>
        </div>
        <div className="footer-students">
          <span>Shiva Meena (24UCSE4038)</span>
          <span>Sachin Kumar Golia (24UCSE4035)</span>
        </div>
        <div className="footer-preferences"><ThemeSwitch />{!user && <EffectsSwitch />}</div>
      </div>
    </footer>
  );
}

export default Footer;
