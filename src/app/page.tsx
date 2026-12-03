import { redirect } from "next/navigation";

/** No dashboard page in v1: the home of the app is the searches list (approved 3 December 2026). */
const HomePage = () => {
  redirect("/recherches");
};

export default HomePage;
