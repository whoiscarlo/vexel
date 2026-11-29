/* @refresh reload */
import { render } from "solid-js/web";
import App from "./app";
import { watchForUnsavedUploads } from "./call/uploader";
import "./index.css";

const root = document.getElementById("root");

if (root === null) {
  throw new Error("index.html has no #root element");
}

watchForUnsavedUploads();
render(() => <App />, root);
