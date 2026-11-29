import type { JSX } from "solid-js";
import Button from "../../components/Button";
import Card from "../../components/Card";

const ServerDownPage = (props: { errorText: string; onRetry: () => void }): JSX.Element => {
  return (
    <Card>
      <h1 class="m-0 text-[28px] font-semibold text-strong">Vexel</h1>
      <p class="m-0 text-danger">Can't reach the Vexel server: {props.errorText}</p>
      <Button variant="primary" onClick={() => props.onRetry()}>
        Try again
      </Button>
    </Card>
  );
};

export default ServerDownPage;
