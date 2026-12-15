import FooterComponent from "../../components/FooterComponent.jsx";

export default function WithFooterLayout({ children }) {
  return (
    <>
      {children}
      <FooterComponent />
    </>
  );
}
