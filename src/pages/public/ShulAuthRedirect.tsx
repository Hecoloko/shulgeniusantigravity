import { Navigate, useLocation, useParams } from "react-router-dom";

export default function ShulAuthRedirect() {
  const { slug } = useParams();
  const location = useLocation();

  const target = `/s/${slug}/login${location.search}${location.hash}`;
  return <Navigate to={target} replace />;
}
