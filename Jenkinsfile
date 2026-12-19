pipeline {
  agent any
  environment {
    DH = 'harshithreddi'
  }
  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }
    stage('Build Images') {
      steps {
        sh 'docker build -t $DH/mern-server:latest ./server'
        sh 'docker build -t $DH/mern-client:latest ./client'
      }
    }
    stage('Push Images') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'U', passwordVariable: 'P')]) {
          sh 'echo $P | docker login -u $U --password-stdin'
          sh 'docker push $DH/mern-server:latest'
          sh 'docker push $DH/mern-client:latest'
        }
      }
    }
    stage('Deploy to AWS') {
      steps {
        sshagent(['mern-ssh']) {
          sh 'ssh -o StrictHostKeyChecking=no ubuntu@54.79.74.123 "sudo docker compose pull && sudo docker compose up -d && sudo docker image prune -f"'
        }
      }
    }
  }
  post {
    always {
      sh 'docker image prune -f'
    }
  }
}
