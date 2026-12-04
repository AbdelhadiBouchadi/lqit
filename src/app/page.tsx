import { redirect } from "next/navigation";

/** No dashboard page: the searches list is the app's home. */
const HomePage = () => {
  redirect("/recherches");
};

export default HomePage;
