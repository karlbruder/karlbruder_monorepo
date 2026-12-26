"""Withdraw published bracket results after a sporting change."""


def clear_publication(state):
    state["completed"] = False
    state.pop("final_order", None)
