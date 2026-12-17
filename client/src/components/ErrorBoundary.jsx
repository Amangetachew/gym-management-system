import React from 'react';
import { Button, Result } from 'antd';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <Result
          status="error"
          title="Something went wrong"
          subTitle={this.state.error?.message || 'A JavaScript error occurred.'}
          extra={
            <Button type="primary" onClick={() => { this.setState({ error: null }); window.location.href = '/'; }}>
              Go to home
            </Button>
          }
        />
      );
    }
    return this.props.children;
  }
}
